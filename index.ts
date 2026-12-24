import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { formatSearchResults } from "./format.ts";
import { callDeepSeek } from "./http.ts";
import { buildImageSearchBody, buildTextSearchBody, checkFetchUrl } from "./request.ts";

function commonSearchParameters() {
  return {
    count: Type.Optional(
      Type.Integer({ minimum: 1, maximum: 50, description: "Number of results to return (default: 10)" }),
    ),
    ori_question: Type.Optional(
      Type.Union([Type.String({ minLength: 1, maxLength: 10000 }), Type.Null()], {
        description: "Original question for context",
      }),
    ),
    localization: Type.Optional(Type.String({ description: "IP address used for localization" })),
    need_content: Type.Optional(Type.Boolean({ description: "Include page content in results" })),
  };
}

export default function (pi: ExtensionAPI) {
  pi.registerTool({
    name: "deepseek_search",
    label: "DeepSeek Search",
    description:
      'Search web pages. Supports site:, -site:, -term, -"phrase", "phrase", lang:, after:, before:, and the OR operator. Returns each result with its title, URL, snippet, and optional page content.',
    promptSnippet: "Search web pages (supports site:, lang:, and OR)",
    promptGuidelines: [
      "Use deepseek_search to search the web. Cite each result with its original page title and URL.",
    ],
    parameters: Type.Object({
      query: Type.String({
        minLength: 1,
        maxLength: 10000,
        pattern: "\\S",
        description: "Search query",
      }),
      ...commonSearchParameters(),
    }),
    async execute(_toolCallId, params, signal, _onUpdate, ctx) {
      const data = await callDeepSeek(ctx, "search", buildTextSearchBody(params), signal);
      return { content: [{ type: "text", text: formatSearchResults(data) }], details: {} };
    },
  });

  pi.registerTool({
    name: "deepseek_image_search",
    label: "DeepSeek Image Search",
    description:
      "Search images with a text query or a reference image. Set type to text_to_image for text queries or image_to_image for image queries. image_to_image takes an image URL or base64 data and an optional crop region. Returns each result with its title, URL, snippet, image links, and optional page content.",
    promptSnippet: "Search images by text or reference image",
    promptGuidelines: [
      "Use deepseek_image_search to search images by text query or reference image. Cite each image with its image URL, source page title, and source page URL.",
    ],
    parameters: Type.Object({
      type: Type.Union([Type.Literal("text_to_image"), Type.Literal("image_to_image")], {
        description: "Search mode: text_to_image or image_to_image",
      }),
      query: Type.Optional(
        Type.String({
          minLength: 1,
          maxLength: 10000,
          pattern: "\\S",
          description: "Text query; required for text_to_image and optional for image_to_image",
        }),
      ),
      image: Type.Optional(
        Type.Object(
          {
            url: Type.Optional(
              Type.String({ minLength: 1, maxLength: 8192, description: "Image URL (HTTP or HTTPS, no credentials)" }),
            ),
            base64: Type.Optional(
              Type.String({ minLength: 1, description: "Base64 image data without the data: prefix" }),
            ),
            region: Type.Optional(
              Type.Object(
                {
                  x_min: Type.Optional(Type.Number({ minimum: 0, maximum: 1, description: "Left edge (default: 0)" })),
                  y_min: Type.Optional(Type.Number({ minimum: 0, maximum: 1, description: "Top edge (default: 0)" })),
                  x_max: Type.Optional(Type.Number({ minimum: 0, maximum: 1, description: "Right edge (default: 1)" })),
                  y_max: Type.Optional(
                    Type.Number({ minimum: 0, maximum: 1, description: "Bottom edge (default: 1)" }),
                  ),
                },
                { description: "Crop region; coordinates are in [0, 1]" },
              ),
            ),
          },
          { description: "Image source for image_to_image" },
        ),
      ),
      ...commonSearchParameters(),
    }),
    async execute(_toolCallId, params, signal, _onUpdate, ctx) {
      const data = await callDeepSeek(ctx, "search", buildImageSearchBody(params), signal);
      return { content: [{ type: "text", text: formatSearchResults(data) }], details: {} };
    },
  });

  pi.registerTool({
    name: "deepseek_fetch",
    label: "DeepSeek Fetch",
    description: "Fetch a web page as Markdown. Returns the page title, URL, and Markdown content.",
    promptSnippet: "Fetch a web page as Markdown",
    promptGuidelines: [
      "Use deepseek_fetch to read a web page as Markdown. Cite each page with its original URL and title.",
    ],
    parameters: Type.Object({
      url: Type.String({ minLength: 1, maxLength: 8192, description: "HTTP or HTTPS URL without credentials" }),
    }),
    async execute(_toolCallId, params, signal, _onUpdate, ctx) {
      const url = checkFetchUrl(params.url);
      const data = await callDeepSeek(ctx, "fetch", { url }, signal);
      if (typeof data?.content !== "string") {
        throw new Error("DeepSeek fetch returned no page content");
      }
      const title = typeof data.title === "string" ? data.title : "";
      const header = `${title ? `Title: ${title}\n` : ""}URL: ${url}`;
      return { content: [{ type: "text", text: `${header}\n\n${data.content}` }], details: {} };
    },
  });
}
