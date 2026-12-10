import { Router } from "express";
import { and, eq, desc, inArray, sql } from "drizzle-orm";
import { db, pool } from "../db.js";
import { customers, accounts, transactions, shipments, trackingEvents } from "../schema.js";
import { requireCustomer } from "../auth.js";

const router = Router();
const websiteId = 10;

const ensureActiveCustomer = async (customerId: number, res: any) => {
  const result = await pool.query("SELECT status FROM customers WHERE id=$1 AND website_id=$2 LIMIT 1", [customerId, websiteId]);
  const customer = result.rows[0];
  if (!customer) { res.status(404).json({ error: "Not found" }); return false; }
  if (customer.status !== "active") { res.status(403).json({ error: "Customer account is not active" }); return false; }
  return true;
};



// POST /api/customer/profile/photo
// Store a small optimized image directly in PostgreSQL so it survives app restarts and redeployments.
let profilePhotoColumnReady: Promise<void> | null = null;

async function ensureProfilePhotoColumn() {
  if (!profilePhotoColumnReady) {
    profilePhotoColumnReady = pool.query(
      "ALTER TABLE customers ADD COLUMN IF NOT EXISTS profile_photo_url TEXT",
    ).then(() => undefined).catch((error) => {
      profilePhotoColumnReady = null;
      throw error;
    });
  }
  await profilePhotoColumnReady;
}
router.post("/profile/photo", requireCustomer, async (req, res) => {
  try {
    const customerId = Number((req as any).customer?.userId);
    if (!Number.isSafeInteger(customerId) || customerId <= 0) {
      res.status(401).json({ error: "Customer authentication required" });
      return;
    }
    if (!await ensureActiveCustomer(customerId, res)) return;

    await ensureProfilePhotoColumn();

    const profilePhotoUrl = req.body?.profilePhotoUrl;
    if (typeof profilePhotoUrl !== "string" || profilePhotoUrl.length > 80 * 1024) {
      res.status(400).json({ error: "Choose an image under 5 MB. The image is optimized automatically before saving." });
      return;
    }
    const match = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(profilePhotoUrl);
    if (!match) {
      res.status(400).json({ error: "Please upload a JPG, PNG or WebP image." });
      return;
    }
    const imageBytes = Buffer.from(match[1], "base64");
    if (
      imageBytes.length < 4 ||
      imageBytes.length > 56 * 1024 ||
      imageBytes[0] !== 0xff ||
      imageBytes[1] !== 0xd8 ||
      imageBytes[2] !== 0xff
    ) {
      res.status(400).json({ error: "The selected image could not be validated. Please choose another photo." });
      return;
    }

    const result = await pool.query(
      "UPDATE customers SET profile_photo_url=$1, updated_at=NOW() WHERE id=$2 AND website_id=$3 AND status='active' RETURNING profile_photo_url",
      [profilePhotoUrl, customerId, websiteId],
    );
    if (!result.rowCount) {
      res.status(404).json({ error: "Customer account not found" });
      return;
    }
    res.json({ profilePhotoUrl: result.rows[0].profile_photo_url });
  } catch (error) {
    console.error("[customer profile photo] upload failed", error);
    res.status(500).json({ error: "Unable to save your profile picture right now. Please try again." });
  }
});

// GET /api/customer/profile
router.get("/profile", requireCustomer, async (req, res) => {
  try {
    const { userId } = (req as any).customer;
    if (!await ensureActiveCustomer(userId, res)) return;
    const result = await pool.query(
      "SELECT id, username, first_name AS \"firstName\", last_name AS \"lastName\", email, phone, status FROM customers WHERE id=$1 AND ($2::integer IS NULL OR website_id=$2) LIMIT 1",
      [userId, websiteId],
    );
    const c = result.rows[0];
    if (!c) { res.status(404).json({ error: "Not found" }); return; }
    res.json(c);
  } catch {
    res.status(500).json({ error: "Failed" });
  }
});

// GET /api/customer/accounts
router.get("/accounts", requireCustomer, async (req, res) => {
  try {
    const { userId } = (req as any).customer;
    if (!await ensureActiveCustomer(userId, res)) return;
    const accountScope = websiteId === null
      ? eq(accounts.customerId, userId)
      : and(eq(accounts.customerId, userId), eq(accounts.websiteId, websiteId));
    const list = await db.select().from(accounts).where(accountScope);
    res.json(list);
  } catch (error) {
    console.error("[standalone customer accounts] request failed", error);
    res.status(500).json({ error: "Failed" });
  }
});

// GET /api/customer/transactions
router.get("/transactions", requireCustomer, async (req, res) => {
  try {
    const { userId } = (req as any).customer;
    if (!await ensureActiveCustomer(userId, res)) return;
    const myAccounts = await db.select({ id: accounts.id }).from(accounts)
      .where(and(eq(accounts.customerId, userId), eq(accounts.websiteId, websiteId)));
    const ids = myAccounts.map(a => a.id);
    if (ids.length === 0) { res.json([]); return; }
    const list = await db.select().from(transactions)
      .where(and(inArray(transactions.accountId, ids), eq(transactions.websiteId, websiteId)))
      .orderBy(desc(transactions.createdAt)).limit(100);
    res.json(list);
  } catch {
    res.status(500).json({ error: "Failed" });
  }
});

// GET /api/customer/shipments
router.get("/shipments", requireCustomer, async (req, res) => {
  try {
    const { userId } = (req as any).customer;
     const list = await db.select().from(shipments)
       .where(sql`${shipments.customerId} = ${userId} AND (${websiteId} IS NULL OR ${shipments.websiteId} = ${websiteId})`)
      .orderBy(desc(shipments.createdAt));
    res.json(list);
  } catch {
    res.status(500).json({ error: "Failed" });
  }
});

// GET /api/customer/tracking/:trackingNumber
 router.get("/tracking/:trackingNumber", requireCustomer, async (req, res) => {
  try {
    const normalizedTrackingNumber = String(req.params.trackingNumber ?? "").trim().toLowerCase();
    if (!normalizedTrackingNumber) { res.status(400).json({ error: "Tracking number required" }); return; }
     const [shipment] = await db.select().from(shipments).where(
       sql`lower(btrim(${shipments.trackingNumber})) = ${normalizedTrackingNumber} AND (${websiteId} IS NULL OR ${shipments.websiteId} = ${websiteId})`,
    ).limit(1);
    if (!shipment) { res.status(404).json({ error: "Shipment not found" }); return; }
     const events = await db.select().from(trackingEvents).where(eq(trackingEvents.shipmentId, shipment.id)).orderBy(desc(trackingEvents.eventTime));
     res.json({ shipment, events: events.map(event => ({ ...event, timestamp: event.eventTime })) });
  } catch {
    res.status(500).json({ error: "Failed" });
  }
});

export default router;
