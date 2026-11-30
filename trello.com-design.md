---
version: alpha
name: Trello Atlassian
description: A clean, high-contrast productivity system with bright blue action states and generous whitespace.
colors:
  primary: "#0065FF"
  secondary: "#0052CC"
  tertiary: "#091E42"
  neutral: "#FFFFFF"
  surface: "#F4F5F7"
  on-surface: "#091E42"
  error: "#DE350B"
  primary-60: "#4C9AFF"
  primary-70: "#2684FF"
  primary-80: "#0052CC"
  border: "#DFE1E6"
  muted: "#6B778C"
typography:
  headline-display:
    fontFamily: "Charlie Display"
    fontSize: 48px
    fontWeight: 500
    lineHeight: 60px
    letterSpacing: 0px
  headline-lg:
    fontFamily: "Charlie Display"
    fontSize: 39px
    fontWeight: 500
    lineHeight: 48px
    letterSpacing: 0px
  headline-md:
    fontFamily: "Charlie Display"
    fontSize: 31px
    fontWeight: 500
    lineHeight: 37px
    letterSpacing: 0px
  headline-sm:
    fontFamily: "Charlie Display"
    fontSize: 25px
    fontWeight: 500
    lineHeight: 30px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Charlie Text"
    fontSize: 20px
    fontWeight: 400
    lineHeight: 30px
    letterSpacing: 0px
  body-md:
    fontFamily: "Charlie Text"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Charlie Text"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Charlie Text"
    fontSize: 19px
    fontWeight: 400
    lineHeight: 28px
    letterSpacing: 0px
  label-md:
    fontFamily: "Charlie Text"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  label-sm:
    fontFamily: "Charlie Text"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0px
rounded:
  none: 0px
  sm: 4px
  md: 8px
  lg: 12px
  xl: 16px
  full: 9999px
spacing:
  xs: 8px
  sm: 20px
  md: 40px
  lg: 52px
  xl: 128px
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.neutral}"
    typography: "{typography.label-lg}"
    rounded: "{rounded.sm}"
    padding: "8px 24px"
    size: "205px"
    height: "60px"
  button-primary-hover:
    backgroundColor: "{colors.secondary}"
    textColor: "{colors.neutral}"
    rounded: "{rounded.sm}"
  button-secondary:
    backgroundColor: "{colors.neutral}"
    textColor: "{colors.secondary}"
    typography: "{typography.label-lg}"
    rounded: "{rounded.sm}"
    padding: "8px 24px"
    size: "205px"
    height: "60px"
  button-tertiary:
    backgroundColor: "transparent"
    textColor: "{colors.secondary}"
    typography: "{typography.label-md}"
    rounded: "{rounded.none}"
    padding: "0px"
  card:
    backgroundColor: "{colors.neutral}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.md}"
    padding: "32px"
  input:
    backgroundColor: "{colors.neutral}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.sm}"
    padding: "12px 16px"
  chip:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.full}"
    padding: "6px 12px"
---

# Trello Atlassian

## Overview
Trello presents itself as a friendly, highly usable productivity brand: professional enough for teams, but upbeat and approachable. The page feels spacious and lightweight, with a strong emphasis on clarity, quick actions, and visual calm. Bright blue CTAs, large friendly headlines, and generous whitespace make the experience feel optimistic and efficient rather than dense or corporate.

## Colors
- **Primary (#0065FF):** The signature Trello blue used for main actions, links, and emphasis. It should be reserved for high-intent interactions like primary buttons and key navigational affordances.
- **Secondary (#0052CC):** A deeper interactive blue used for secondary actions and hover-like emphasis. It reinforces the brand without competing with the primary action color.
- **Tertiary (#091E42):** A deep navy used for headline and body text, giving the interface strong contrast and a trustworthy editorial tone.
- **Neutral (#FFFFFF):** The base white used for page backgrounds, cards, inputs, and button fills in secondary variants.
- **Surface (#F4F5F7):** A soft gray surface tone for subtle background separation, chips, and low-emphasis UI states.
- **Border (#DFE1E6):** A light divider color for inputs, quiet outlines, and structural separation.
- **Muted (#6B778C):** A subdued supporting text color for secondary content, metadata, and low-priority labels.
- **Error (#DE350B):** A clear, warm red reserved for destructive states, validation errors, and alerts.
- **Primary range (#4C9AFF / #2684FF / #0052CC):** Use these as tonal steps when indicating hover, focus, or layered emphasis without leaving the blue brand family.

## Typography
Trello uses two complementary fonts: Charlie Display for prominent headings and Charlie Text for UI and body copy. The display face is medium-weight and rounded enough to feel human, while the text face stays highly legible at smaller sizes and in button labels.

Headlines use `headline-display`, `headline-lg`, `headline-md`, and `headline-sm` with 500 weight and tight, clean tracking. They are large, confident, and often set in short multi-line blocks for landing-page storytelling.

Body text should use `body-lg` for hero copy and `body-md` or `body-sm` for supporting content, legal text, and utility messaging. Labels and buttons use `label-lg` or `label-md`, with the larger label size matching the prominent CTA treatment visible in the screenshot.

There is little to no visible uppercase styling or letter-spacing drama; the system depends more on weight, size, and spacing than on typographic decoration.

## Layout & Spacing
The layout is built around a wide, centered hero composition with a clear left-right split: text and conversion controls on the left, product illustration on the right. It feels fluid and expansive rather than boxed into a narrow container, but the content still follows strong alignment and comfortable max-width discipline.

Spacing follows a clear rhythm based on 8px increments, with larger jumps at `sm` (20px), `md` (40px), `lg` (52px), and `xl` (128px) for major page sections. Use `xs` for small intra-component gaps, `sm` for control grouping, `md` for content blocks, and `xl` to separate major zones like hero content from global banners or footer areas.

Controls and cards use generous internal padding so the interface never feels cramped. Inputs and buttons should maintain clear spacing between fields, legal copy, and helper actions, with a bias toward vertical breathing room over dense stacking.

## Elevation & Depth
The visual system is mostly flat and airy, with depth created through contrast, whitespace, and selective shadows rather than heavy layering. Cards and popover-like surfaces use soft, low-opacity shadows to separate them from the white background without adding visual weight.

The primary depth cue is subtle shadowing on elevated surfaces, especially `card`, which uses a gentle blue-gray shadow to suggest lift. Borders are also used sparingly, mainly for form fields and structural clarity, while the page itself stays largely borderless and clean.

This means hierarchy should come from size, color, and spacing first, and from shadow second. Avoid dramatic blur or heavy elevation styles that would conflict with the product’s restrained, modern tone.

## Shapes
The shape language is softly rounded but still practical and efficient. Interactive elements use the small radius scale, especially `rounded.sm` for buttons and inputs, while larger containers can use `rounded.md` for cards and panels.

The overall feel is approachable and polished rather than pill-heavy or ultra-geometric. Corners should remain modest, with `rounded.full` reserved for chips or avatars where a fully rounded form is semantically appropriate.

## Components
Buttons are the clearest brand signal in the system. `button-primary` should be a filled blue CTA with white text, `rounded.sm`, and a minimum touch target close to the observed 60px height; it is the default action style for sign-up and conversion moments. `button-primary-hover` should deepen toward `secondary` while preserving white text. `button-secondary` should invert the treatment with a white background, blue text, and a blue border, keeping the same sizing and padding rhythm. `button-tertiary` should be text-only, transparent, and visually quiet for links like “Watch video.”

Cards should use `card` with a white background, soft rounding, generous `32px` padding, and subtle shadow. They are meant to feel lightweight and content-forward, not like raised dashboard panels.

Inputs should use `input` with a white fill, light border, and comfortable internal padding. They should be readable and approachable, with no heavy outline styling unless focused states are explicitly added; the form pattern in the screenshot is simple and low-friction.

Chips and small badges should feel subdued and compact, using `chip` with a surface background and fully rounded corners. Keep them informational, not prominent.

Links should remain blue and understated, without underlines unless needed for accessibility or hover affordance. Supporting actions and legal text should rely on `label-md` or `body-sm` rather than custom one-off styling.

## Do's and Don'ts
- Do keep primary actions bright blue and visually dominant.
- Do use generous whitespace to preserve the calm, open landing-page feel.
- Do pair large display headlines with smaller, readable body copy.
- Do keep corners modest and consistent across buttons, inputs, and cards.
- Don't introduce heavy shadows or dark surfaces that make the UI feel bulky.
- Don't overuse borders; reserve them for forms and structural separation.
- Don't rely on uppercase labels or exaggerated tracking for emphasis.
- Don't make secondary actions as visually loud as the main CTA.