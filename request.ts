const MAX_IMAGE_BYTES = 32 * 1024 * 1024;

function checkUrl(value: string, label: string): string {
  if (value.length > 8192) {
    throw new Error(`${label} exceeds 8192 characters`);
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${label} must use HTTP or HTTPS`);
  }
  if ((url.protocol !== "http:" && url.protocol !== "https:") || !url.hostname) {
    throw new Error(`${label} must use HTTP or HTTPS`);
  }
  if (url.username || url.password) {
    throw new Error(`${label} must not include credentials`);
  }
  return value;
}

export function checkFetchUrl(value: string): string {
  return checkUrl(value, "Fetch URL");
}

function checkImageBase64(value: string): string {
  if (/^data:/i.test(value)) {
    throw new Error("image.base64 must not include the data: prefix");
  }
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(value) || value.length % 4 !== 0) {
    throw new Error("image.base64 must be standard base64 without whitespace");
  }
  if (Buffer.byteLength(value, "base64") > MAX_IMAGE_BYTES) {
    throw new Error("image.base64 must decode to at most 32 MiB");
  }
  return value;
}

function checkSearchQuery(value: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error("Search query must not be empty");
  }
  if (value.length > 10000) {
    throw new Error("Search query must be at most 10000 characters");
  }
  return value;
}

function applyCommonFields(body: Record<string, unknown>, params: any): void {
  for (const key of ["count", "ori_question", "localization", "need_content"]) {
    if (params[key] !== undefined) {
      body[key] = params[key];
    }
  }
}

export function buildTextSearchBody(params: any): Record<string, unknown> {
  if (params.query === undefined || params.query === null) {
    throw new Error("deepseek_search requires a query");
  }
  const body: Record<string, unknown> = { query: checkSearchQuery(params.query) };
  applyCommonFields(body, params);
  return body;
}

export function buildImageSearchBody(params: any): Record<string, unknown> {
  const { type } = params;
  if (type !== "text_to_image" && type !== "image_to_image") {
    throw new Error("type must be text_to_image or image_to_image");
  }

  const body: Record<string, unknown> = { type };
  if (type === "image_to_image") {
    body.image = buildImageInput(params.image);
    if (params.query !== undefined && params.query !== null) {
      body.query = checkSearchQuery(params.query);
    }
  } else {
    if (params.query === undefined || params.query === null) {
      throw new Error("text_to_image requires a query");
    }
    body.query = checkSearchQuery(params.query);
    if (params.image !== undefined && params.image !== null) {
      throw new Error("text_to_image does not accept an image");
    }
  }

  applyCommonFields(body, params);
  return body;
}

function buildImageInput(source: any): Record<string, unknown> {
  if (!source || typeof source !== "object") {
    throw new Error("image_to_image requires image.url or image.base64");
  }
  const hasUrl = source.url !== undefined && source.url !== null;
  const hasBase64 = source.base64 !== undefined && source.base64 !== null;
  if (hasUrl === hasBase64) {
    throw new Error("Set exactly one of image.url or image.base64");
  }

  const image: Record<string, unknown> = {};
  if (hasUrl) {
    if (typeof source.url !== "string") {
      throw new Error("image.url must be a string");
    }
    image.url = checkUrl(source.url, "Image URL");
  } else {
    if (typeof source.base64 !== "string") {
      throw new Error("image.base64 must be a string");
    }
    image.base64 = checkImageBase64(source.base64);
  }

  if (source.region !== undefined && source.region !== null) {
    const region = checkRegion(source.region);
    if (Object.keys(region).length > 0) {
      image.region = region;
    }
  }
  return image;
}

function checkRegion(region: any): Record<string, number> {
  if (typeof region !== "object") {
    throw new Error("image.region must be an object");
  }
  const coord = (name: string, fallback: number): number => {
    const value = region[name];
    if (value === undefined || value === null) {
      return fallback;
    }
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1) {
      throw new Error(`image.region.${name} must be a number in [0, 1]`);
    }
    return value;
  };
  const xMin = coord("x_min", 0);
  const yMin = coord("y_min", 0);
  const xMax = coord("x_max", 1);
  const yMax = coord("y_max", 1);
  if (xMax <= xMin) {
    throw new Error("image.region.x_max must exceed x_min");
  }
  if (yMax <= yMin) {
    throw new Error("image.region.y_max must exceed y_min");
  }
  const normalized: Record<string, number> = {};
  for (const key of ["x_min", "y_min", "x_max", "y_max"]) {
    const value = region[key];
    if (value !== undefined && value !== null) {
      normalized[key] = value;
    }
  }
  return normalized;
}
