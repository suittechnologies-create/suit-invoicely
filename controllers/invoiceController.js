import Invoice from "../models/invoiceModel.js";
import path from "path";
import mongoose from "mongoose";

const API_BASE = "http://localhost:5000";

// --- Helpers ---

function getAuth(req) {
  // Get the userId injected by the requireAuth middleware
  const userId = req.auth?.userId;
  if (!userId) {
    throw new Error("Unauthorized: User ID not found in request");
  }
  return { userId };
}

function parseItemsField(items) {
  if (Array.isArray(items)) return items;
  if (typeof items === "string") {
    try {
      return JSON.parse(items);
    } catch (e) {
      return [];
    }
  }
  return [];
}

function computeTotals(items, taxPercent) {
  let subtotal = 0;
  if (Array.isArray(items)) {
    items.forEach((item) => {
      const qty = Number(item.qty || item.quantity || 0);
      const price = Number(item.price || item.rate || item.unitPrice || 0);
      subtotal += qty * price;
    });
  }
  const tax = (subtotal * taxPercent) / 100;
  const total = subtotal + tax;
  return { subtotal, tax, total };
}

function uploadedFilesToUrls(req) {
  const urls = {};
  if (!req.files) return urls;

  // Use the host from the request to make it work on mobile/network
  const protocol = req.protocol;
  const host = req.get('host');
  const baseUrl = `${protocol}://${host}`;

  const mapping = {
    logoName: "logoDataUrl",
    stampName: "stampDataUrl",
    signatureNameMeta: "signatureDataUrl",
    logo: "logoDataUrl",
    stamp: "stampDataUrl",
    signature: "signatureDataUrl",
  };
  Object.keys(mapping).forEach((field) => {
    const arr = req.files[field];
    if (Array.isArray(arr) && arr[0]) {
      const filename =
        arr[0].filename || (arr[0].path && path.basename(arr[0].path));
      if (filename) urls[mapping[field]] = `${baseUrl}/uploads/${filename}`;
    }
  });
  return urls;
}

async function generateUniqueInvoiceNumber(userId, attempts = 5) {
  // Get the count of existing invoices for this user
  const userInvoicesCount = await Invoice.countDocuments({ owner: userId });

  // Start from the next number
  let nextNumber = userInvoicesCount + 1;

  // Try to generate a unique number for this user
  for (let i = 0; i < attempts; i++) {
    const candidate = `INV-${nextNumber.toString().padStart(3, '0')}`;

    // Check if this number exists for THIS USER only
    const exists = await Invoice.exists({ owner: userId, invoiceNumber: candidate });

    if (!exists) {
      return candidate;
    }

    // If exists, try next number
    nextNumber++;
  }

  // Fallback: use timestamp-based number if sequential fails
  const timestamp = Date.now().toString().slice(-6);
  return `INV-${timestamp}`;
}

// --- Controller Methods ---

export async function createInvoice(req, res) {
  try {
    const { userId } = getAuth(req) || {};
    if (!userId) {
      return res
        .status(401)
        .json({ success: false, message: "Authentication required" });
    }

    const body = req.body || {};
    let items = parseItemsField(body.items);
    // Strip 'id' field from items (mobile app uses this for UI, but it conflicts with Mongoose)
    items = items.map(({ id, ...item }) => item);

    // Parse Tax (handle various field names)
    const taxPercent = Number(
      body.taxPercent ?? body.tax ?? body.defaultTaxPercent ?? 0
    );
    const totals = computeTotals(items, taxPercent);
    const fileUrls = uploadedFilesToUrls(req);

    // If client supplied invoiceNumber, ensure it doesn't already exist
    let invoiceNumberProvided =
      typeof body.invoiceNumber === "string" && body.invoiceNumber.trim()
        ? String(body.invoiceNumber).trim()
        : null;

    if (invoiceNumberProvided) {
      const duplicate = await Invoice.exists({
        owner: userId,
        invoiceNumber: invoiceNumberProvided,
      });
      if (duplicate) {
        return res
          .status(409)
          .json({ success: false, message: "Invoice number already exists" });
      }
    }

    // generate a unique invoice number (or use provided) - USER-SPECIFIC
    let invoiceNumber =
      invoiceNumberProvided || (await generateUniqueInvoiceNumber(userId));

    // Build document
    const doc = new Invoice({
      _id: new mongoose.Types.ObjectId(),
      owner: userId, // associate invoice with generic userId
      invoiceNumber,
      issueDate: body.issueDate || new Date().toISOString().slice(0, 10),
      dueDate: body.dueDate || null,
      fromBusinessName: body.fromBusinessName || "",
      fromEmail: body.fromEmail || "",
      fromAddress: body.fromAddress || "",
      fromPhone: body.fromPhone || "",
      fromGst: body.fromGst || "",
      client:
        typeof body.client === "string" && body.client.trim()
          ? { name: body.client } // simple string to object? or parse if JSON string
          : typeof body.client === "object"
            ? body.client
            : {},
      items,
      subtotal: totals.subtotal,
      tax: totals.tax,
      total: totals.total,
      currency: body.currency || "INR",
      status: body.status ? String(body.status).toLowerCase() : "draft",
      taxPercent,
      logoDataUrl:
        fileUrls.logoDataUrl || body.logoDataUrl || body.logo || null,
      stampDataUrl:
        fileUrls.stampDataUrl || body.stampDataUrl || body.stamp || null,
      signatureDataUrl:
        fileUrls.signatureDataUrl ||
        body.signatureDataUrl ||
        body.signature ||
        null,
      signatureName: body.signatureName || "",
      signatureTitle: body.signatureTitle || "",
      notes: body.notes || body.aiSource || "",
    });

    // Save with retry on duplicate-key (race conditions)
    let saved = null;
    let attempts = 0;
    const maxSaveAttempts = 6;
    while (attempts < maxSaveAttempts) {
      try {
        saved = await doc.save();
        break; // success
      } catch (err) {
        // If duplicate invoiceNumber (race), regenerate and retry
        if (
          err &&
          err.code === 11000 &&
          err.keyPattern &&
          err.keyPattern.invoiceNumber
        ) {
          attempts += 1;
          const newNumber = await generateUniqueInvoiceNumber(userId);
          doc.invoiceNumber = newNumber;
          continue;
        }
        throw err;
      }
    }

    if (!saved) {
      return res.status(500).json({
        success: false,
        message: "Failed to create invoice after multiple attempts",
      });
    }

    return res
      .status(201)
      .json({ success: true, message: "Invoice created", data: saved });
  } catch (err) {
    console.error("createInvoice detailed error:", err);
    return res.status(500).json({
      success: false,
      message: "Server error",
      error: err.message,
      stack: process.env.NODE_ENV === 'development' ? err.stack : undefined
    });
  }
}

export async function getInvoices(req, res) {
  try {
    const { userId } = getAuth(req) || {};
    if (!userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    let q = { owner: userId };
    if (req.query.search) {
      const search = req.query.search.trim();
      q.$or = [
        { fromEmail: { $regex: search, $options: "i" } },
        { "client.email": { $regex: search, $options: "i" } },
        { "client.name": { $regex: search, $options: "i" } },
        { invoiceNumber: { $regex: search, $options: "i" } },
      ];
    }
    const invoices = await Invoice.find(q).sort({ createdAt: -1 });
    res.json({ success: true, data: invoices });
  } catch (err) {
    console.error("getInvoices error:", err);
    res.status(500).json({ success: false, message: "Server error" });
  }
}

export async function getInvoiceById(req, res) {
  try {
    const { userId } = getAuth(req) || {};
    const invoice = await Invoice.findById(req.params.id);
    if (!invoice)
      return res
        .status(404)
        .json({ success: false, message: "Invoice not found" });
    // if (invoice.owner !== userId) return res.status(403).json({ success: false, message: "Forbidden" });
    res.json({ success: true, data: invoice });
  } catch (err) {
    console.error("getInvoiceById error:", err);
    res.status(500).json({ success: false, message: "Server error" });
  }
}

export async function updateInvoice(req, res) {
  try {
    const { userId } = getAuth(req) || {};
    if (!userId)
      return res.status(401).json({ success: false, message: "Unauthorized" });

    const { id } = req.params;
    const existing = await Invoice.findOne({ _id: id }); // Add owner check in real app
    if (!existing) {
      return res
        .status(404)
        .json({ success: false, message: "Invoice not found" });
    }

    const body = req.body || {};

    if (
      body.invoiceNumber &&
      String(body.invoiceNumber).trim() !== existing.invoiceNumber
    ) {
      const conflict = await Invoice.findOne({
        invoiceNumber: String(body.invoiceNumber).trim(),
      });
      if (conflict && String(conflict._id) !== String(existing._id)) {
        return res
          .status(409)
          .json({ success: false, message: "Invoice number already exists" });
      }
    }

    const items = parseItemsField(body.items || existing.items);
    const taxPercent = Number(
      body.taxPercent ??
      body.tax ??
      body.defaultTaxPercent ??
      existing.taxPercent ??
      0
    );
    const totals = computeTotals(items, taxPercent);
    const fileUrls = uploadedFilesToUrls(req);

    const update = {
      invoiceNumber: body.invoiceNumber || existing.invoiceNumber,
      issueDate: body.issueDate || existing.issueDate,
      dueDate: body.dueDate || existing.dueDate,
      fromBusinessName: body.fromBusinessName || existing.fromBusinessName,
      fromEmail: body.fromEmail || existing.fromEmail,
      fromAddress: body.fromAddress || existing.fromAddress,
      fromPhone: body.fromPhone || existing.fromPhone,
      fromGst: body.fromGst || existing.fromGst,
      client: body.client || existing.client,
      items,
      subtotal: totals.subtotal,
      tax: totals.tax,
      total: totals.total,
      currency: body.currency || existing.currency,
      status: body.status
        ? String(body.status).toLowerCase()
        : existing.status,
      taxPercent,
      logoDataUrl:
        fileUrls.logoDataUrl ||
        body.logoDataUrl ||
        body.logo ||
        existing.logoDataUrl,
      stampDataUrl:
        fileUrls.stampDataUrl ||
        body.stampDataUrl ||
        body.stamp ||
        existing.stampDataUrl,
      signatureDataUrl:
        fileUrls.signatureDataUrl ||
        body.signatureDataUrl ||
        body.signature ||
        existing.signatureDataUrl,
      signatureName: body.signatureName || existing.signatureName,
      signatureTitle: body.signatureTitle || existing.signatureTitle,
      notes: body.notes || existing.notes,
    };

    const updated = await Invoice.findByIdAndUpdate(id, update, { new: true });
    return res.json({ success: true, data: updated });
  } catch (err) {
    console.error("updateInvoice error:", err);
    if (
      err &&
      err.code === 11000 &&
      err.keyPattern &&
      err.keyPattern.invoiceNumber
    ) {
      return res
        .status(409)
        .json({ success: false, message: "Invoice number already exists" });
    }
    return res.status(500).json({ success: false, message: "Server error" });
  }
}

export async function deleteInvoice(req, res) {
  try {
    const { userId } = getAuth(req) || {};
    await Invoice.findOneAndDelete({ _id: req.params.id }); // Add owner check
    res.json({ success: true, message: "Deleted" });
  } catch (err) {
    console.error("deleteInvoice error:", err);
    res.status(500).json({ success: false, message: "Server error" });
  }
}
