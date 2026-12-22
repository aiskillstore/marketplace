// Verify one known market before showing a link. No wallet or transaction inputs.
const endpoint = "https://www.bitpont.com/api/v1/read/jupiter-lending.vaults";
const address = "nMzVs8GiXMVUENEwkev7JZfDcCENmz18ScheeVRdnb1";
const collateral = { symbol: "SOL", mint: "So11111111111111111111111111111111111111112", decimals: 9 };
const debt = { symbol: "USDC", mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", decimals: 6 };

function incomplete(item) {
  const unavailable = ["stale", "partial", "degraded", "unavailable", "pending", "error", "expired"];
  return item.error != null || item.available === false ||
    item.stale || item.partial || item.isPartial || item.degraded || item.expired ||
    unavailable.includes(item.state) || unavailable.includes(item.status) ||
    unavailable.includes(item.freshness);
}

function matches(assets, expected) {
  if (!Array.isArray(assets) || assets.length !== 1) return false;
  const asset = assets[0];
  return asset?.identityResolved === true && !incomplete(asset) && asset.symbol === expected.symbol &&
    asset.mint === expected.mint && asset.decimals === expected.decimals;
}

export function verify(snapshot) {
  const data = snapshot?.data;
  if (snapshot?.resource !== "jupiter-lending.vaults" || snapshot.state !== "available" ||
      snapshot.freshness !== "observed" || snapshot.pagination !== null ||
      data?.network !== "mainnet-beta" || data.provider !== "jupiter-lend" ||
      incomplete(snapshot) || incomplete(data) || !Array.isArray(data.vaults) ||
      !Number.isSafeInteger(snapshot.observedAt) || snapshot.observedAt < 1e12 ||
      snapshot.observedAt >= 1e13) {
    throw new Error("Expected an observed Solana vault catalog");
  }
  const candidates = data.vaults.filter(row => row?.id === 1 || row?.vaultAddress === address);
  const [vault] = candidates;
  if (candidates.length !== 1 || incomplete(vault) || vault.id !== 1 || vault.vaultAddress !== address ||
      vault.type !== 1 || vault.registeredMarket !== true || vault.identityResolved !== true ||
      vault.smartCol !== false || vault.smartDebt !== false ||
      vault.collateral !== "SOL" || vault.debt !== "USDC" ||
      !matches(vault.collateralAssets, collateral) || !matches(vault.debtAssets, debt)) {
    throw new Error("Missing, ambiguous or changed SOL collateral and USDC debt vault");
  }
  return {
    network: data.network, observedUTC: new Date(snapshot.observedAt).toISOString(),
    vaultId: 1, vaultAddress: address, collateral: { ...collateral }, debt: { ...debt },
    market: "https://www.bitpont.com/earn/solana/borrow/jupiter/1/"
  };
}

export async function read(fetchImpl = fetch) {
  const response = await fetchImpl(endpoint, {
    headers: { Accept: "application/json" }, signal: AbortSignal.timeout(15000), redirect: "error"
  });
  if (response.status === 429) {
    throw new Error("Rate limited. Retry-After: " + (response.headers.get("Retry-After") ?? "unspecified"));
  }
  if (response.status !== 200) throw new Error("HTTP " + response.status);
  return verify(await response.json());
}

if (import.meta.main) {
  try {
    if (process.argv.length !== 3 || process.argv[2] !== "--live") {
      throw new Error("Usage: node check.mjs --live");
    }
    console.log(JSON.stringify(await read(), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
