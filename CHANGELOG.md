# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.2.2] - 2026-12-26

### Changed

- **`POST /generate-colors-from-prompts`**: the agent uses the lowest reasoning level that its model accepts, for faster answers
- **`POST /generate-colors-from-prompts`**: `usage.completionTokens` no longer counts the hidden reasoning tokens

## [1.2.1] - 2026-12-26

### Changed

- **`POST /generate-colors-from-prompts`**: the timeout is now 60 seconds instead of 30

### Fixed

- `package-lock.json` can be installed with npm 10, which the 1.2.0 deployment rejected

## [1.2.0] - 2026-12-26

### Added

- **`POST /generate-colors-from-prompts`**: the response has a `usage` field with the tokens consumed (`promptTokens`, `completionTokens`). The five colors are unchanged
- **`POST /generate-colors-from-prompts`**: limited to 10 requests per minute and per IP address (`429` beyond), prompts limited to 2,000 characters, and a 30-second timeout (`504`)
- `MISTRAL_AGENT_ID` variable: the agent can be changed without touching the code

### Changed

- **`POST /generate-colors-from-prompts`**: errors no longer expose the message returned by Mistral AI
- Updated `@yelbolt/engine-ui-color-palette` to `^1.12.3`, and the vulnerable dependencies that have a compatible fix

## [1.1.1] - 2026-11-16

### Added

- **`tailwind-v4` format of `POST /generate-code`, OKLCH**: `colorSpace: "OKLCH"` writes `--color-<color>-<stop>: oklch(…)` (transparency included), with the same notation as the CSS export. Any other `colorSpace`, including the default `RGB`, keeps the HEX output, so existing requests are unchanged. The semantics file is unchanged: it references the variables

### Changed

- Updated `@yelbolt/engine-ui-color-palette` to `^1.12.2`
- **Changed output — `ui-kit` format of `POST /generate-code`**: the colors are now `UIColor.Token.<Color><Stop>` (`UIColor.Token.<Mode>.<Color><Stop>` with several color modes) instead of `Color.<Color><Stop>`, so the generated code no longer hides SwiftUI's `Color` in a module that also uses SwiftUI. The semantic file follows: `UIColor.SemanticToken.<token>` replaces the top-level `SemanticToken`. Code generated before this release needs to be regenerated and its references updated
- **Changed output — `style-dictionary-v3` and `universal-json` formats, palettes with several color modes**: the semantic file now has one block per color mode, with aliases that include the mode (`{color.Brand.Light.600}`, `Light.Brand.600`). The base `semantic` block of the Style Dictionary v3 file is gone in that case. Single-mode output is unchanged

### Fixed

- **`dtcg-tokens`, `style-dictionary-v3` and `universal-json` formats**: semantic aliases now use the color names the primitives file is keyed with (`{Brand.600}`, `{color.Brand.600}`, `Brand.600`) instead of their kebab-case form, which resolved to nothing as soon as a name had a capital letter or a space
- **`swift-ui` and `ui-kit` formats**: semantic references now match the names the primitive files declare (`Color.Token()` was not valid Swift)
- **`ui-kit` format**: every `UIColor` now carries an `alpha:` (`UIColor(red:green:blue:)` does not exist in UIKit)
- **`swift-ui` format**: a transparent shade took its blue channel from the shade instead of its source color
- **`compose` format**: a transparent shade is written as `0xAARRGGBB`, with 8 digits (it had 10)
- **`resources` format (Android)**: a transparent shade is written as `#AARRGGBB`, the order Android reads, instead of `#RRGGBBAA`
- **`css` and `scss` formats**: the OKLCH lightness of a transparent shade was read from `oklch[0 * 100]`, which wrote `oklch(0% …)`
- **`css` format, P3**: shades are converted from sRGB to Display P3 before they are written in `color(display-p3 …)`; the sRGB values were written as they were, which drew a more saturated color on a P3 screen

## [1.1.0] - 2026-09-17

### Changed

- Updated `@yelbolt/engine-ui-color-palette` to `^1.12.1`
- **Breaking:** `hue.shift` and `chroma.shift` (on colors and on the global palette `shift`) now take a `ShiftCurveConfiguration` object (`{ min, max, value, curve: 'LINEAR' | 'HYPERBOLA' | 'FREE' }`) instead of a plain `number`, to support dynamic per-lightness shifting — affects the request bodies of `POST /publish-palette` and `PATCH /update-published-palette`
- `validatePublishBody`/`validateUpdateBody` updated to validate the new shift curve shape
- Default `hue`/`chroma` values (`fillColorDefaults`) updated to match the engine's neutral shift values (hue neutral `0`, chroma neutral `100`)

## [1.0.2] - 2026-07-26

### Changed

- Migrated the palette engine dependency from `@a_ng_d/utils-ui-color-palette` to `@yelbolt/engine-ui-color-palette` (`^1.10.3`) — updated across `package.json`, all handler imports (`palette.ts`, `community.ts`, `helpers.ts`, `validation.ts`), dynamic `System` class import, error messages, and the OpenAPI spec

## [1.0.1] - 2026-07-25

### Added

- OpenAPI description rewritten as a full onboarding guide: "Getting started" section with the passkey/SSE authentication flow, an endpoint-group overview table, and the complete list of `generate-code` output formats
- CHANGELOG and README project badges

### Changed

- Production server URL updated to `https://api.ui-color-palette.com/v1` in the OpenAPI specification

## [1.0.0] - 2026-05-14

### Added

- Complete OpenAPI 3.x specification for all endpoints
- Public asset serving via Cloudflare Workers static assets

## [0.5.4] - 2026-05-14

### Changed

- `share_published_palette` and `unshare_published_palette` now set and clear the `published_at` timestamp on palette records

## [0.5.3] - 2026-05-10

### Added

- `/v1/preview` endpoint — generates an SVG image from compact palette data

## [0.5.2] - 2026-05-10

### Changed

- Updated Wrangler to 4.86.0

## [0.5.1] - 2026-05-10

### Added

- Mixpanel integration for API event tracking per endpoint call

### Changed

- Converted function declarations to arrow functions for consistency

## [0.5.0] - 2026-05-10

No substantive changes — version bump only.

## [0.4.6] - 2026-05-10

### Added

- `toCompactPaletteData` transform — converts full palette output into a flat array of shade rows
- Validation functions and types for publish and update request bodies
- Palette and theme helper utilities; updated worker route registrations

## [0.4.5] - 2026-05-09

### Added

- `fillColorDefaults` and `fillThemeDefaults` — missing optional fields in request bodies are filled with sensible defaults

## [0.4.4] - 2026-05-08

### Added

- Palette generation endpoints now accept an optional `system` configuration (`schema` + `bindings`) and return library data alongside palette shades

### Changed

- Updated `@a_ng_d/utils-ui-color-palette` to 1.10.1

## [0.4.3] - 2026-04-28

### Changed

- README updated to document versioned endpoint paths (`/v1/...`) and clarify endpoint descriptions

## [0.4.2] - 2026-04-24

### Fixed

- Request bodies now support partial configurations — missing fields are filled with defaults
- Preset, color, and theme entries without an `id` are assigned unique IDs automatically

## [0.4.1] - 2026-04-23

### Changed

- Documented `/v1/generate-code` input structure in README

## [0.4.0] - 2026-04-19

### Added

- Supabase environment variables wired into `wrangler.toml`
- Cloudflare Workers observability logs enabled

### Changed

- Updated `@a_ng_d/utils-ui-color-palette` to 1.9.0

## [0.3.1] - 2026-04-18

### Fixed

- Corrected project name in `wrangler.toml` to match API naming convention

## [0.3.0] - 2026-04-12

### Added

- Passkey authentication flow with Server-Sent Events (SSE) support
- Full palette CRUD via Supabase: create, read, update, delete operations for published palettes
- `uid` for deterministic palette ID generation
- URL fetching and WASM PNG decoding for dominant color extraction
- Vitest test suite with Supabase mocks for authenticated endpoints

## [0.2.0] - 2026-04-09

### Added

- Supabase integration for user authentication and palette data persistence

## [0.1.0] - 2026-04-09

### Added

- `/v1/generate-colors-from-prompts` — AI color generation from a natural language prompt using Mistral
- `/v1/create-color-harmony` — generates complementary, analogous, triadic, tetradic, compound, and square harmonies from an RGB base color
- `/v1/extract-dominant-colors` — extracts dominant colors from an image using k-means clustering with WASM PNG decoding
- TypeScript types and `tsconfig.json`

## [0.0.2] - 2025-06-05

### Added

- Initial release: Cloudflare Workers, TypeScript, Wrangler, Prettier
- `/v1/get-palette` — generates a complete color palette from base configuration and themes
- `/v1/generate-code` — exports palette tokens in multiple formats
- `/v1/get-color-system` — builds a semantic color system from taxonomy bindings
- `/v1/get-published-palette` and `/v1/list-published-palettes` — community read endpoints

[1.2.2]: https://github.com/a-ng-d/api-ui-color-palette/compare/v1.2.1...v1.2.2
[1.2.1]: https://github.com/a-ng-d/api-ui-color-palette/compare/v1.2.0...v1.2.1
[1.2.0]: https://github.com/a-ng-d/api-ui-color-palette/compare/v1.1.1...v1.2.0
[1.1.1]: https://github.com/a-ng-d/api-ui-color-palette/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/a-ng-d/api-ui-color-palette/compare/v1.0.2...v1.1.0
[1.0.2]: https://github.com/a-ng-d/api-ui-color-palette/compare/v1.0.1...v1.0.2
[1.0.1]: https://github.com/a-ng-d/api-ui-color-palette/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/a-ng-d/api-ui-color-palette/compare/v0.5.4...v1.0.0
[0.5.4]: https://github.com/a-ng-d/api-ui-color-palette/compare/v0.5.3...v0.5.4
[0.5.3]: https://github.com/a-ng-d/api-ui-color-palette/compare/v0.5.2...v0.5.3
[0.5.2]: https://github.com/a-ng-d/api-ui-color-palette/compare/v0.5.1...v0.5.2
[0.5.1]: https://github.com/a-ng-d/api-ui-color-palette/compare/v0.5.0...v0.5.1
[0.5.0]: https://github.com/a-ng-d/api-ui-color-palette/compare/v0.4.6...v0.5.0
[0.4.6]: https://github.com/a-ng-d/api-ui-color-palette/compare/v0.4.5...v0.4.6
[0.4.5]: https://github.com/a-ng-d/api-ui-color-palette/compare/v0.4.4...v0.4.5
[0.4.4]: https://github.com/a-ng-d/api-ui-color-palette/compare/v0.4.3...v0.4.4
[0.4.3]: https://github.com/a-ng-d/api-ui-color-palette/compare/v0.4.2...v0.4.3
[0.4.2]: https://github.com/a-ng-d/api-ui-color-palette/compare/v0.4.1...v0.4.2
[0.4.1]: https://github.com/a-ng-d/api-ui-color-palette/compare/v0.4.0...v0.4.1
[0.4.0]: https://github.com/a-ng-d/api-ui-color-palette/compare/v0.3.1...v0.4.0
[0.3.1]: https://github.com/a-ng-d/api-ui-color-palette/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/a-ng-d/api-ui-color-palette/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/a-ng-d/api-ui-color-palette/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/a-ng-d/api-ui-color-palette/compare/v0.0.2...v0.1.0
[0.0.2]: https://github.com/a-ng-d/api-ui-color-palette/releases/tag/v0.0.2
