/**
 * Every runtime core supports (browsers, Node) has a global `TextDecoder`, but core
 * compiles against plain ES2023 without DOM or Node types, so declare the part it uses.
 */
declare class TextDecoder {
  constructor(label?: string);
  decode(input?: Uint8Array): string;
}
