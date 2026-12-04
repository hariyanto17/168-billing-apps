export const STAGING_DATABASE_NAME = "api_relay_cloud";
export const STAGING_DATABASE_HOST = "127.0.0.1";
export const STAGING_DATABASE_USER = "ticketing_app";

export const isStagingBootstrapConfirmed = (
  env: NodeJS.ProcessEnv = process.env
): boolean => {
  const port = Number(env.PGPORT);
  return (
    env.NODE_ENV === "production" &&
    env.CLOUD_ENVIRONMENT === "staging" &&
    env.PGDATABASE === STAGING_DATABASE_NAME &&
    env.CLOUD_STAGING_BOOTSTRAP_CONFIRM === STAGING_DATABASE_NAME &&
    env.PGHOST === STAGING_DATABASE_HOST &&
    env.CLOUD_STAGING_DATABASE_HOST_CONFIRM === STAGING_DATABASE_HOST &&
    Number.isInteger(port) &&
    port >= 1 &&
    port <= 65535 &&
    env.PGUSER === STAGING_DATABASE_USER &&
    !env.PGSCHEMA
  );
};

export const isStagingBootstrapTarget = (
  env: NodeJS.ProcessEnv = process.env
): boolean =>
  isStagingBootstrapConfirmed(env) &&
  env.CLOUD_STAGING_BOOTSTRAP_FLOW === "1";
