import { createClerkClient } from '@clerk/clerk-sdk-node';
import dotenv from 'dotenv';

dotenv.config();

const clerkClient = createClerkClient({
    secretKey: process.env.CLERK_SECRET_KEY,
    publishableKey: process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY // Adding this for extra safety in production
});

/**
 * Middleware to protect routes and inject Clerk user metadata
 */
export const requireAuth = async (req, res, next) => {
    try {
        // In mobile apps, token is usually passed in the 'Authorization' header as 'Bearer <token>'
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ success: false, error: 'Unauthorized: No token provided' });
        }

        const token = authHeader.split(' ')[1];

        // Verify the session/token with Clerk
        // Note: Clerk SDK in Node usually needs the session token or a JWT
        // For simple backend API with Clerk, we can verify the session
        const sessionClaims = await clerkClient.verifyToken(token);

        if (!sessionClaims || !sessionClaims.sub) {
            return res.status(401).json({ success: false, error: 'Unauthorized: Invalid token' });
        }

        const userId = sessionClaims.sub;
        req.auth = { userId };

        // --- Metadata Tagging Logic ---
        // We check if the user is already tagged. If not, we tag them.
        // This ensures every user who logs in via this backend gets the 'SuitTechnologies' label.

        const user = await clerkClient.users.getUser(userId);

        if (!user.publicMetadata.registered_via) {
            await clerkClient.users.updateUserMetadata(userId, {
                publicMetadata: {
                    registered_via: 'InvoiceAI_Mobile',
                    ecosystem: 'SuitTechnologies',
                    first_active_on: new Date().toISOString()
                }
            });
            console.log(`[Auth] Tagged new user: ${userId}`);
        } else {
            // Update last activity
            await clerkClient.users.updateUserMetadata(userId, {
                publicMetadata: {
                    ...user.publicMetadata,
                    last_active_app: 'InvoiceAI_Mobile',
                    last_active_at: new Date().toISOString()
                }
            });
        }

        next();
    } catch (error) {
        console.error('[Auth Error]: Full Error Object:', error);
        console.error('[Auth Error]: Message:', error.message);
        return res.status(401).json({
            success: false,
            error: 'Unauthorized: Session expired or invalid',
            debug: error.message
        });
    }
};

export default clerkClient;
