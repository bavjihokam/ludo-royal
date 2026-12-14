import { redirect } from "next/navigation";
import { ShoppingBag } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/mongodb";
import { ensureDefaultPlatformData } from "@/lib/seed-defaults";
import { getOrCreateGameWallet } from "@/lib/wallet-service";
import StoreClient from "@/components/store/StoreClient";
import LocalizedText from "@/components/common/LocalizedText";

export const dynamic = "force-dynamic";

export default async function StorePage({ searchParams }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  await ensureDefaultPlatformData();
  const db = await getDb();
  const sp = await searchParams;
  const initialTab = String(sp?.tab || "all");

  const [productDocs, inventoryDocs, wallet] = await Promise.all([
    db.collection("store_products").find({ active: true }).sort({ featured: -1, priceInr: 1 }).toArray(),
    db.collection("user_inventory").find({ userId: user.id, revoked: { $ne: true } }).toArray(),
    getOrCreateGameWallet(user.id),
  ]);

  const products = productDocs.map((p) => ({
    productId: p.productId,
    name: p.name,
    category: p.category,
    description: p.description,
    priceInr: p.priceInr,
    coinsAmount: Number(p.coinsAmount || 0),
    priceCoins:
      p.category === "coin_pack"
        ? 0
        : Math.max(100, Math.floor(Number(p.priceCoins || Number(p.priceInr || 49) * 25))),
    previewData: p.previewData || {},
    featured: Boolean(p.featured),
  }));

  const inventory = inventoryDocs.map((i) => ({
    productId: i.productId,
    productName: i.productName,
    category: i.category,
    equipped: Boolean(i.equipped),
    previewData: i.previewData || {},
  }));

  return (
    <main className="max-w-5xl mx-auto px-4 py-6 space-y-5">
      <div>
        <h1 className="text-2xl font-black text-white flex items-center gap-2">
          <ShoppingBag className="w-6 h-6 text-purple-400" />
          <LocalizedText k="storePageTitle" />
        </h1>
        <p className="text-xs text-slate-400">
          <LocalizedText k="storePageSub" />
        </p>
      </div>
      <StoreClient
        products={products}
        inventory={inventory}
        user={user}
        coinBalance={wallet.balance}
        initialCategory={initialTab}
      />
    </main>
  );
}
