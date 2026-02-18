import mongoose from "mongoose";

const invoiceSchema = new mongoose.Schema(
  {
    owner: { type: String, required: true }, // Associate with user
    invoiceNumber: { type: String, required: true },
    issueDate: { type: Date, default: Date.now },
    dueDate: { type: Date },

    //Business info
    fromBusinessName: { type: String, default: "" },
    fromEmail: { type: String, default: "" },
    fromAddress: { type: String, default: "" },
    fromPhone: { type: String, default: "" },
    fromGst: { type: String, default: "" },

    // Client info
    // Store as object or string? Controller handles both, but schema should be specific or Mixed.
    // Based on controller, it uses client: {name, email...}
    client: {
      name: { type: String, default: "" },
      email: { type: String, default: "" },
      address: { type: String, default: "" },
      city: { type: String, default: "" },
      state: { type: String, default: "" },
      zip: { type: String, default: "" },
      country: { type: String, default: "" },
      phone: { type: String, default: "" },
    },

    items: [
      {
        // Flexible item structure
        description: String,
        rate: Number,
        price: Number, // alias
        unitPrice: Number, // alias
        qty: Number,
        quantity: Number, // alias
      },
      { _id: false } // Disable automatic _id for subdocuments
    ],

    currency: { type: String, default: "INR" },
    status: {
      type: String,
      enum: ["draft", "unpaid", "paid", "overdue", "pending"],
      default: "draft",
    },

    logoDataUrl: { type: String, default: null },
    stampDataUrl: { type: String, default: null },
    signatureDataUrl: { type: String, default: null },

    signatureName: { type: String, default: "" },
    signatureTitle: { type: String, default: "" },

    taxPercent: { type: Number, default: 18 },

    subtotal: { type: Number, default: 0 },
    tax: { type: Number, default: 0 },
    total: { type: Number, default: 0 },

    notes: { type: String, default: "" },
    subtotalLabel: { type: String, default: "Subtotal" },
    taxLabel: { type: String, default: "Sales Tax" },
    totalLabel: { type: String, default: "Total" }
  },
  { timestamps: true }
);

// Add compound unique index to allow same invoice number for different owners
invoiceSchema.index({ owner: 1, invoiceNumber: 1 }, { unique: true });

const Invoice = mongoose.model("Invoice", invoiceSchema);
export default Invoice;