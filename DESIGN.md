---
name: BlackBelt Bootcamp
description: Mobile training log and programme planner for athletes and coaches.
colors:
  action: "#940b2f"
  press: "#700920"
  paper: "#ffffff"
  ink: "#141215"
  rule: "#d8d6d8"
  muted: "#59545a"
  comparison: "#326482"
  night-paper: "#151316"
  night-rule: "#494347"
  night-accent: "#ff829c"
  night-comparison: "#a1dbf8"
typography:
  display:
    fontFamily: 'Oswald, "Arial Narrow", sans-serif'
    fontSize: "clamp(2.25rem, 10vw, 3.65rem)"
    fontWeight: 700
    lineHeight: 1.09
    letterSpacing: "-.026em"
  counter:
    fontFamily: 'Oswald, "Arial Narrow", sans-serif'
    fontSize: "clamp(2.7rem, 14vw, 4.5rem)"
    fontWeight: 700
    lineHeight: 1.18
  body:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif'
  label:
    fontFamily: '-apple-system, BlinkMacSystemFont, Arial, sans-serif'
    fontSize: ".8rem"
    fontWeight: 800
    lineHeight: 1.35
    letterSpacing: ".095em"
rounded:
  segment: "3px"
  stepper: "4px"
  control: "5px"
spacing:
  segment: "6px"
  row: "12px"
  gutter: "16px"
  counters: "18px"
components:
  log-set:
    backgroundColor: "{colors.action}"
    textColor: "{colors.paper}"
    rounded: "{rounded.control}"
    width: "100%"
  log-set-active:
    backgroundColor: "{colors.press}"
  secondary:
    textColor: "{colors.muted}"
  day-current:
    backgroundColor: "{colors.action}"
    textColor: "{colors.paper}"
    rounded: "{rounded.segment}"
    padding: "5px 0"
  counter:
    typography: "{typography.counter}"
    textColor: "{colors.ink}"
    padding: "3px 0 14px"
  set-segment:
    backgroundColor: "{colors.rule}"
    height: "18px"
    rounded: "{rounded.segment}"
  tab-selected:
    textColor: "{colors.action}"
---
# Design System: BlackBelt Bootcamp

## Overview

**Creative North Star: "The training ledger"**

A ruled page puts the exercise, load and reps in reading order. Condensed headings keep long names legible on a phone. The woven belt separates the week from the next session.

During a lift, the same weave records progress one set at a time. The athlete can read the current set above the counters and find its action below the timer.

**Key Characteristics:**

- Condensed exercise names and large tabular figures
- Flat sections divided by fine rules
- One burgundy action for the current set

## Colors

### Primary

Burgundy marks the next action, the current day and selected tabs. Darken it on press. Keep white lettering on filled actions in both themes. Night mode uses pink for accent text and focus.

### Secondary

Use blue for the second chart series and its key. Switch to the lighter comparison colour at night.

### Neutral

Use ink on paper for names and figures, muted text for supporting details and pale rules between rows. Night mode reverses the text and paper contrast and darkens the rules.

## Typography

Use bold Oswald for exercise names, session titles and counters. Set headings in capitals except for the athlete date. Keep system sans for instructions and controls, with tabular numerals throughout. Small uppercase labels have wider tracking than headings.

## Layout

Centre the home column at up to 660px, the workout at 650px and the result at 680px. At widths up to 460px, keep 16px side gutters. Split the week into seven equal columns and the counters into two. Let set status and options span both counters.

At up to 540px wide and 720px high, reduce the exercise heading to 2rem and counters to 2.65rem. Keep the dock above the bottom safe area and reserve 245px below workout content.

## Elevation & Depth

Keep panels, controls and navigation flat. Separate the dock from the page with a fine top border. Reserve heavy ink rules for major sections. The belt supplies texture.

## Shapes

Keep section edges square. Round interactive controls slightly and join each pair of stepper buttons along a straight shared edge.

## Components

- **Belt and set strip.** Use the existing belt mark and belt-weave.webp. Show completed sets in dark weave, the current set in burgundy weave and future sets in grey. Reveal completed segments only when motion is allowed.
- **Counters.** Centre each editable value above two 48px minimum controls. Outline invalid values and show a nearby explanation.
- **Workout dock.** Place the timer above the full-width Log set button. Include the set number, disable while saving and show Saving… in place. Keep Skip for now and Finish workout below in muted text.
- **Navigation.** Underline the selected workspace tab. Strengthen the active bottom icon stroke. Show today's date on burgundy and underline completed days.
- **Focus.** Give keyboard focus a 3px accent outline with a 3px offset.

## Do's and Don'ts

### Do:

- **Do** keep the current set number visible beside its progress.
- **Do** allow long exercise names to wrap.

### Don't:

- **Don't** give secondary workout actions a competing filled button.
- **Don't** add floating shadows to the ruled training list.
