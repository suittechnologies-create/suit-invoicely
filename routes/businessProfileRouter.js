import express from "express";
import { requireAuth } from "../middleware/auth.js";
import multer from "multer";
import path from "path";
import {
    getBusinessProfile,
    createOrUpdateBusinessProfile,
} from "../controllers/businessProfileController.js";

const router = express.Router();

// Multer setup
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
    { name: "logoName", maxCount: 1 },
    { name: "stampName", maxCount: 1 },
    { name: "signatureNameMeta", maxCount: 1 },
]);

router.use(requireAuth);

router.get("/", getBusinessProfile);
router.post("/", uploadFields, createOrUpdateBusinessProfile);
router.put("/", uploadFields, createOrUpdateBusinessProfile); // Alias for update

export default router;
