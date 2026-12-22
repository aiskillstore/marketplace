---
name: yapkin
description: Save words and phrases the user is learning to their Yapkin flashcards, show their deck, and check how many cards are due. Use when the user is learning a language with Yapkin and asks to save, list or review vocabulary.
---

# Yapkin flashcards

Yapkin is a language-learning app for Spanish, French, German, Italian, Portuguese and Japanese. This plugin connects the Yapkin MCP server (`https://mcp.yapkin.app/mcp`). The first time a Yapkin tool runs, the user signs in with their Yapkin account and approves access.

## When to use

- The user meets a word or phrase in the language they are learning and wants to keep it: call `save_flashcard`.
- The user asks what they have saved, or wants a quiz: call `list_flashcards`.
- The user asks whether they have reviews waiting: call `get_due_flashcards`.
- You are not sure which language the user is studying: call `get_my_courses` first.

## How to save a good card

1. Save the word or phrase in the target language, as it is normally written (keep accents).
2. Give a short, natural English meaning. One meaning per card.
3. Prefer a short chunk the learner will reuse (`me gustaría`) over a single inflected form taken out of context.
4. Saving a card that already exists changes nothing, so it is safe to retry.

## Limits

Free Yapkin accounts have a weekly save limit. If a tool answers that Premium is required, tell the user plainly and point them to https://learn.yapkin.app/paywall. Do not retry in a loop.

## Privacy

Only send words and phrases the user asked to save. Never send other personal data to Yapkin.
