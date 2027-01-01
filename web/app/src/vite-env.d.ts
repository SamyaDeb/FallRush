/// <reference types="vite/client" />
/** harden #8: content hash of public/chain at build time (vite.config.ts), appended as ?v= to every /chain/ URL */
declare const __CHAIN_V__: string;
/** docs/24: true only with LOBBY=1 (vite.config.ts): the lobby test page */
declare const __LOBBY__: boolean;
