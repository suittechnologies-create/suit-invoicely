import { BusinessProfile } from "../models/businessProfileModel.js";
import path from "path";

// Helper to get Base URL dynamically
function getBaseUrl(req) {
  const protocol = req.protocol;
  const host = req.get('host');
  return `${protocol}://${host}`;
}

function getAuth(req) {
  const userId = req.auth?.userId;
  if (!userId) {
    throw new Error("Unauthorized: User ID not found in request");
  }
  return { userId };
}

function uploadedFilesToPaths(req) {
  const paths = {};
  if (!req.files) return paths;

  const logoArr = req.files.logo || req.files.logoName || [];
  const stampArr = req.files.stamp || req.files.stampName || [];
  const sigArr = req.files.signature || req.files.signatureNameMeta || [];

  if (logoArr[0]) paths.logoUrl = `/uploads/${logoArr[0].filename}`;
  if (stampArr[0]) paths.stampUrl = `/uploads/${stampArr[0].filename}`;
  if (sigArr[0]) paths.signatureUrl = `/uploads/${sigArr[0].filename}`;

  return paths;
}

// Helper to make URLs absolute for the frontend
function makeUrlsAbsolute(profile, baseUrl) {
  if (!profile) return null;
  const p = profile.toObject();
  if (p.logoUrl && p.logoUrl.startsWith('/')) p.logoUrl = `${baseUrl}${p.logoUrl}`;
  if (p.stampUrl && p.stampUrl.startsWith('/')) p.stampUrl = `${baseUrl}${p.stampUrl}`;
  if (p.signatureUrl && p.signatureUrl.startsWith('/')) p.signatureUrl = `${baseUrl}${p.signatureUrl}`;
  return p;
}

export async function getBusinessProfile(req, res) {
  try {
    const { userId } = getAuth(req) || {};
    const profile = await BusinessProfile.findOne({ owner: userId });

    // Convert relative paths to absolute URLs for the frontend
    const baseUrl = getBaseUrl(req);
    const data = makeUrlsAbsolute(profile, baseUrl);

    res.json({ success: true, data: data || {} });
  } catch (err) {
    console.error("getBusinessProfile error:", err);
    res.status(500).json({ success: false, message: "Server error" });
  }
}

export async function createOrUpdateBusinessProfile(req, res) {
  try {
    const { userId } = getAuth(req) || {};
    if (!userId)
      return res.status(401).json({ success: false, message: "Unauthorized" });

    const body = req.body || {};
    const filePaths = uploadedFilesToPaths(req);

    let profile = await BusinessProfile.findOne({ owner: userId });

    if (!profile) {
      // CREATE
      profile = new BusinessProfile({
        owner: userId,
        businessName: body.businessName || "",
        email: body.email || "",
        address: body.address || "",
        phone: body.phone || "",
        gst: body.gst || "",
        taxId: body.taxId || "",
        logoUrl: filePaths.logoUrl || body.logoUrl || null,
        stampUrl: filePaths.stampUrl || body.stampUrl || null,
        signatureUrl: filePaths.signatureUrl || body.signatureUrl || null,
        signatureOwnerName: body.signatureOwnerName || "",
        signatureOwnerTitle: body.signatureOwnerTitle || "",
        defaultTaxPercent: body.defaultTaxPercent !== undefined ? Number(body.defaultTaxPercent) : 18,
      });
    } else {
      // UPDATE
      if (body.businessName !== undefined) profile.businessName = body.businessName;
      if (body.email !== undefined) profile.email = body.email;
      if (body.address !== undefined) profile.address = body.address;
      if (body.phone !== undefined) profile.phone = body.phone;
      if (body.gst !== undefined) profile.gst = body.gst;
      if (body.taxId !== undefined) profile.taxId = body.taxId;

      // Update image paths if new files uploaded
      if (filePaths.logoUrl) profile.logoUrl = filePaths.logoUrl;
      else if (body.logoUrl !== undefined) {
        // If it's an absolute URL from frontend, store only the path part
        profile.logoUrl = body.logoUrl ? body.logoUrl.replace(/^https?:\/\/[^\/]+/, '') : null;
      }

      if (filePaths.stampUrl) profile.stampUrl = filePaths.stampUrl;
      else if (body.stampUrl !== undefined) {
        profile.stampUrl = body.stampUrl ? body.stampUrl.replace(/^https?:\/\/[^\/]+/, '') : null;
      }

      if (filePaths.signatureUrl) profile.signatureUrl = filePaths.signatureUrl;
      else if (body.signatureUrl !== undefined) {
        profile.signatureUrl = body.signatureUrl ? body.signatureUrl.replace(/^https?:\/\/[^\/]+/, '') : null;
      }

      if (body.signatureOwnerName !== undefined) profile.signatureOwnerName = body.signatureOwnerName;
      if (body.signatureOwnerTitle !== undefined) profile.signatureOwnerTitle = body.signatureOwnerTitle;
      if (body.defaultTaxPercent !== undefined) profile.defaultTaxPercent = Number(body.defaultTaxPercent);
    }

    await profile.save();

    const baseUrl = getBaseUrl(req);
    const data = makeUrlsAbsolute(profile, baseUrl);

    return res.json({ success: true, data: data });
  } catch (err) {
    console.error("createOrUpdateBusinessProfile error:", err);
    res.status(500).json({ success: false, message: "Server error" });
  }
}

