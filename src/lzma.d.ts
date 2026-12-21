declare module "lzma" {
  const lzma: {
    decompress(input: Uint8Array | number[], callback: (result: any, error?: any) => void): void;
  };
  export default lzma;
}
