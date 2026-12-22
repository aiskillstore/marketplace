# TikTok sign-up on iPhone

Checked on iPhone with iOS 27.0.1 and TikTok 48.1.0. Match controls by label, not position.

Follow this guide only when the task asks you to create a TikTok account and gives the details it needs: the email or phone number, the birthdate and the password. Otherwise stop at the login sheet, the Terms screen or the birthday screen and ask the person. Never invent an email, phone number, birthdate or password.

## Opening sign-up

1. Tap Profile in the bottom bar, then Login, then "Create an account" at the bottom.
2. Sign-up opens on a phone number field. The "Use email instead" link switches it to email and then reads "Use phone instead". It is one link that switches back and forth, not a tab bar.
3. While you type an email, the keyboard shows chips such as @gmail.com, @yahoo.com and @outlook.com. A stray tap on one adds that ending to the email. Read the field back before you tap Next.

## The email code

- The code screen shows six separate digit boxes with no text field behind them, so `device_fill` does not work there.
- To enter the code, put the six digits on the phone's clipboard with `device_clipboard`. Long-press a code box, tap Allow Paste, then tap Paste. TikTok submits the code.
- Use the code the person gives you. Resend unlocks after a 60-second countdown. Only the newest code works: an earlier one returns expired or incorrect.

## The birthday

- The birthday screen opens on today's date with three wheels: month, day and year. It has no text field and no picker wheel node to set directly.
- A tap on a wheel picks the row at that height, not the row by its label. Read the full date in the header after every change.
- Enter only the birthdate the task gives.

## The phone number screen

After the birthday, email sign-up on iPhone can open "For security purposes, link your phone number to your account". It has an "Enter phone number" field, a country picker and Next. Next stays disabled until 10 digits are entered, and there is no Skip.

If the task gives no phone number to link, stop and ask the person. If the task only needs public search or the feed, back out and continue signed out.
