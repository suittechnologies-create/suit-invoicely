import express from "express";
import { requireAuth } from "../middleware/auth.js";
import multer from "multer";
import path from "path";
import {
    createInvoice,
    getInvoices,
    getInvoiceById,
    updateInvoice,
    deleteInvoice,
} from "../controllers/invoiceController.js";

const router = express.Router();

// Multer setup for file uploads (Logo, Stamp, Signature)
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, "uploads/");
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
        cb(null, uniqueSuffix + path.extname(file.originalname));
    },
});
const upload = multer({ storage });

const uploadFields = upload.fields([
    { name: "logo", maxCount: 1 },
    { name: "stamp", maxCount: 1 },
    { name: "signature", maxCount: 1 },
    { name: "logoName", maxCount: 1 }, // For compatibility with frontend keys if they differ
    { name: "stampName", maxCount: 1 },
    { name: "signatureNameMeta", maxCount: 1 },
]);

// Routes (All protected)
router.use(requireAuth);

router.get("/", getInvoices);
router.get("/:id", getInvoiceById);
router.post("/", uploadFields, createInvoice);
router.put("/:id", uploadFields, updateInvoice);
router.delete("/:id", deleteInvoice);

export default router;
