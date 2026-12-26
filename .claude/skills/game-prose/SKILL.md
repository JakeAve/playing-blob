---
name: game-prose
description: Use when writing or changing any words in Playing Blob — hints, evolve captions, labels, screen reader text, the README — or when naming a new body part, food, event or screen. Gives the audience, the settled names and the caption patterns.
---

# Playing Blob prose

**Reader:** 8th or 9th grade, playing for the first time. Real biology words are welcome.

## Names

Use these words in anything a player sees or hears. The code keeps its older names.

| Say                     | Never say                         | In code           |
| ----------------------- | --------------------------------- | ----------------- |
| receptor                | socket, mouth                     | `sockets`         |
| cilia                   | whiskers                          | `wary`            |
| flagellum, two flagella | tail (except to explain the word) | `tails`           |
| eyespots                | eyes, awareness                   | `aware`           |
| budding                 | fast splitting                    | `splitting`       |
| vacuole                 | storage, fat                      | `splitting`       |
| species                 | kind, type                        | `kindOf`, `kinds` |
| blob                    | cell, creature                    | `Blob`            |
| evolve, change          | mutate, upgrade                   | `orderChange`     |
| split in two, divide    | reproduce                         | `reproduce`       |
| burns energy            | tiring, costs                     | `upkeep`          |

A new part gets its real biological name if it has one that fits what it does. Say what
it is in a few plain words the first time it's offered: "Tiny hairs that sense poison".

## Where the words live

- `src/words.ts`: hints, the tutorial's lessons, captions, and `describe` for screen readers. `src/words.test.ts` lists the caption titles.
- `src/*.svelte`: labels, each in the part of the screen it belongs to.

## Patterns

- **Hints:** up to three short sentences, for something new in the opening. An
  exclamation point is fine here, because something just arrived.
- **Lessons:** the tutorial, called "How to play" on its buttons. A short title, then up to two
  sentences. It teaches how to play, and hints tell what just arrived, so poison, new colors,
  predators and cilia stay out of it.
- **Captions:** a title that names the change, then what it gains and what it costs.
  No part is simply better than another, so never leave out the cost.
  - Part gained: **Cilia** / Tiny hairs that sense poison, but burn more energy near it.
  - Part lost: **No cilia** / Eats poison again, but burns less energy.
  - Food: name the color and the shape, **Also eats blue circles**, because a blob needs
    to match both.
- **Length:** a caption fits a 12rem card on a phone, about 60 characters after the title.
- **Leave unexplained:** poison tides, famines and swarms. Finding those out is the game.
