/// <reference types="vite/client" />

declare const __APP_VERSION__: string;

interface ZohoEmbeddedApp {
  init: () => Promise<void> | void;
  on: (event: string, handler: (data?: unknown) => void) => void;
}

interface ZohoNamespace {
  embeddedApp: ZohoEmbeddedApp;
  CRM: {
    CONNECTION: {
      invoke: (connectionName: string, request: Record<string, unknown>) => Promise<unknown>;
    };
    API: {
      getOrgVariable: (apiName: string) => Promise<unknown>;
    };
    CONFIG: {
      getCurrentUser: () => Promise<unknown>;
    };
  };
}

declare const ZOHO: ZohoNamespace | undefined;
