function ascii(bytes: Uint8Array, start: number, end: number) {
  return new TextDecoder().decode(bytes.subarray(start, end));
}

function startsWith(bytes: Uint8Array, signature: number[]) {
  return (
    bytes.length >= signature.length &&
    signature.every((value, index) => bytes[index] === value)
  );
}

export function getImageExtension(bytes: Uint8Array) {
  if (startsWith(bytes, [137, 80, 78, 71, 13, 10, 26, 10])) return "png";
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "jpg";
  if (
    bytes.length >= 12 &&
    ascii(bytes, 0, 4) === "RIFF" &&
    ascii(bytes, 8, 12) === "WEBP"
  ) {
    return "webp";
  }
  if (bytes.length >= 6 && ["GIF87a", "GIF89a"].includes(ascii(bytes, 0, 6))) {
    return "gif";
  }
  if (startsWith(bytes, [0x42, 0x4d])) return "bmp";
  if (
    startsWith(bytes, [0x49, 0x49, 0x2a, 0x00]) ||
    startsWith(bytes, [0x4d, 0x4d, 0x00, 0x2a]) ||
    startsWith(bytes, [0x49, 0x49, 0x2b, 0x00]) ||
    startsWith(bytes, [0x4d, 0x4d, 0x00, 0x2b])
  ) {
    return "tiff";
  }
  if (startsWith(bytes, [0x00, 0x00, 0x01, 0x00])) return "ico";
  if (bytes.length >= 12 && ascii(bytes, 4, 8) === "ftyp") {
    const brands = [ascii(bytes, 8, 12)];
    for (let offset = 16; offset + 4 <= bytes.length; offset += 4) {
      brands.push(ascii(bytes, offset, offset + 4));
    }
    if (brands.some((brand) => brand === "avif" || brand === "avis")) {
      return "avif";
    }
    if (
      ["heic", "heix", "hevc", "hevx"].some((brand) => brands.includes(brand))
    ) {
      return "heic";
    }
    if (
      ["heif", "heim", "heis", "hevm", "hevs", "mif1", "msf1"].some((brand) =>
        brands.includes(brand),
      )
    ) {
      return "heif";
    }
    if (brands.includes("jxl ")) return "jxl";
  }
  if (
    startsWith(
      bytes,
      [0x00, 0x00, 0x00, 0x0c, 0x6a, 0x50, 0x20, 0x20, 0x0d, 0x0a, 0x87, 0x0a],
    )
  ) {
    return "jp2";
  }
  if (startsWith(bytes, [0xff, 0x0a])) return "jxl";
  return null;
}
