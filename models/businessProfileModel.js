import mongoose from "mongoose";

const businessProfileSchema = new mongoose.Schema(
    {
        owner: { type: String, required: true }, // Clerk userId or similar
        businessName: { type: String, default: "" },
        email: { type: String, default: "" },
        address: { type: String, default: "" },
        phone: { type: String, default: "" },
        gst: { type: String, default: "" },
        taxId: { type: String, default: "" },
        logoUrl: { type: String, default: null },
        stampUrl: { type: String, default: null },
        signatureUrl: { type: String, default: null },
        signatureOwnerName: { type: String, default: "" },
        signatureOwnerTitle: { type: String, default: "" },
        defaultTaxPercent: { type: Number, default: 18 },
    },
    { timestamps: true }
);

export const BusinessProfile = mongoose.model("BusinessProfile", businessProfileSchema);
