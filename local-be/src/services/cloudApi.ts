export const getCloudApiBase = (): string => {
  const configured = process.env.CLOUD_API_URL?.trim();
  if (!configured) throw new Error("CLOUD_API_URL is not configured.");
  const url = new URL(configured);
  const loopback = ["localhost", "127.0.0.1", "::1"].includes(url.hostname);
  if (
    (url.protocol !== "https:" && !(url.protocol === "http:" && loopback)) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error("CLOUD_API_URL must be an HTTPS URL or a loopback development URL.");
  }
  return `${url.origin}${url.pathname.replace(/\/$/, "")}`;
};
