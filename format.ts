function resultMeta(result: any): string {
  const parts: string[] = [];
  if (result.site_name) {
    parts.push(`Site: ${result.site_name}`);
  }
  if (result.date) {
    parts.push(`Published: ${result.date}`);
  }
  if (typeof result.authority === "number" && result.authority >= 0) {
    parts.push(`Authority: ${result.authority}/4`);
  }
  if (typeof result.rerank_score === "number") {
    parts.push(`Relevance: ${result.rerank_score.toFixed(2)}/3`);
  }
  return parts.length > 0 ? `\n${parts.join(" | ")}` : "";
}

function formatImage(image: any): string {
  if (!image || typeof image !== "object") {
    return "";
  }
  const lines: string[] = [];
  if (image.image_alt) {
    lines.push(`Alt text: ${image.image_alt}`);
  }
  if (image.url) {
    lines.push(`Image URL: ${image.url}`);
  }
  if (image.thumbnail_url) {
    lines.push(`Thumbnail URL: ${image.thumbnail_url}`);
  }
  if (image.originurl) {
    lines.push(`Original image URL: ${image.originurl}`);
  }
  return lines.length > 0 ? `\n${lines.join("\n")}` : "";
}

function formatContent(content: unknown): string {
  if (typeof content === "string") {
    return content;
  }
  if (!Array.isArray(content)) {
    return "";
  }
  const parts: string[] = [];
  for (const segment of content) {
    if (!segment || typeof segment !== "object") {
      continue;
    }
    if (segment.type === "text" && typeof segment.text === "string") {
      if (segment.text) {
        parts.push(segment.text);
      }
    } else if (segment.type === "image") {
      const alt = typeof segment.img_alt === "string" ? segment.img_alt.replace(/[\[\]]/g, "") : "";
      const url = typeof segment.img_url === "string" ? segment.img_url : "";
      const label = alt || "image";
      if (url) {
        parts.push(`![${label}](${url})`);
      } else if (alt) {
        parts.push(`[Image: ${alt}]`);
      } else {
        parts.push("[Image]");
      }
    }
  }
  return parts.join("\n");
}

export function formatSearchResults(data: any): string {
  if (!Array.isArray(data?.results)) {
    throw new Error("DeepSeek response is missing a results list");
  }
  const text = data.results
    .map((result: any, index: number) => {
      const summary = result.summary || result.snippet || "";
      const content = formatContent(result.content);
      return (
        `${index + 1}. ${result.title}\n${result.url}${resultMeta(result)}${formatImage(result.image)}\n${summary}` +
        `${content ? `\n\n${content}` : ""}`
      );
    })
    .join("\n\n");
  return text || "No results found";
}
