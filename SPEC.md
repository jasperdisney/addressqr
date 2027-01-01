# addressqr specification, version 1

This document describes the picture precisely enough to reproduce it in any language. The code in `src` is the reference: where the two disagree, the code is right and this document has a bug.

One unit is one QR square. The point (0, 0) is the top left corner of the code, without its margin. Square (x, y) has its center at (x + 0.5, y + 0.5).

## 1. Content

The code contains the 42 characters of the address, `0x` included, capitalized as in [EIP-55](https://eips.ethereum.org/EIPS/eip-55). There is no `ethereum:` prefix. Input in mixed case must have a valid checksum.

## 2. Symbol

A standard QR code (ISO/IEC 18004), version 5, error correction level L, byte mode. That is 37 × 37 squares with 108 data bytes and 26 check bytes in a single block.

The symbol is shown turned 90 degrees clockwise: the square at column `c`, row `r` of the standard appears at x = 36 − r, y = c. All coordinates below are as shown.

A white margin of 4 squares on every side is part of the picture.

## 3. Text

The first line shows characters 1–8 after `0x`, then three dots. The second shows three dots, then the last 8 characters.

- A character is 2 wide and 5 tall, measured between pen centers. The shapes are in [`src/font.ts`](src/font.ts).
- The first line starts at (0.5, 10.5). In the second line, the last character starts at (26.5, 17.5).
- The three dots are 1 apart: at x = 26.5, 27.5, 28.5 and y = 13.5 in the first line, and at x = 0.5, 1.5, 2.5 and y = 20.5 in the second.
- Characters come in groups of four. The next character starts 3 further right, or 4 at the start of a group.
- Within a group, the pairs `14 7a 7c 7d 7e Fa Fc Fd Fe a7 b7 c7 e7` are 2 apart instead of 3.
- An `E` before any of `0468Cacdef`, or an `F` before any of `0124689ACf`, moves 0.16 to the right. A `7` before `a`, `c`, `d` or `e` moves 0.1 to the left, unless it follows one of `4567EFabcdef`. Both neighbors must be in the same group to count. A shift moves no other character, and it only affects the drawing: it never changes which squares are dark.

The **text squares** are x 0–29, y 9–23 and x 8–27, y 8, except the four that hold fixed bits (section 4): x 0–3, y 23. That leaves 466. A text square is dark if its center lies inside a letter or a text dot, drawn with the pen widths in section 6, and light otherwise.

## 4. Free bits

Bits are numbered in the order the QR standard stores them. Bits 0–351 are fixed: the mode, the length, the address and a 4-bit end marker. Data bits 352–863 start as the usual padding (`EC 11 EC 11 …`), and are free to change.

A **flip** is a set of squares that change together. Each free bit gives one flip: its own square, and those of the check bits that depend on it.

1. List the 512 flips in bit order.
2. Go through the text squares in bit order. For text square number `i`, starting at 0, find the first flip at position `i` or later that contains it, and swap that flip with the one at position `i`. Then combine it (exclusive or) with every other flip that contains the square.

Flips 0–465 now each change exactly one text square. Flips 466–511 change none; these are the **spare flips**.

## 5. Choosing the picture

For each mask 0–7:

1. Draw the symbol with the starting bits.
2. For every text square with the wrong color, apply its flip.
3. Go through the spare flips in order. Apply each one, keep it if the score is now lower, undo it if not, and carry on with the next. Repeat until a full round changes nothing.

Take the mask with the lowest score, or the first of them if there is a tie. Then repeat step 3 on it with a longer list: the 46 spare flips, followed by every combination of two of them, in the order (0, 1), (0, 2) … (44, 45).

### Score

The **pattern squares** are all squares, including the four fixed ones at x 0–3, y 23, except the text squares, the three corner squares with their white rims, and the small 5 × 5 square. Pattern squares at x ≥ 30, y 8–28 form the **side strip**, where lines run up and down. Everywhere else they run across.

A dark pattern square is a **dot** if neither neighbor along its line direction is a dark pattern square in the same part. The score adds up:

| Points | For each |
| --- | --- |
| 5 | 2 × 2 block of dark pattern squares |
| 0.5 | 2 × 2 block of light pattern squares |
| 1 | dot |
| 3 | pair of dots next to each other, across the line direction, in the same part (three in a row are two pairs) |

## 6. Drawing

Everything is drawn with a round pen.

| Part | Pen width |
| --- | --- |
| Letters | 0.82. The dot in `0` and the bar in `e` are 0.68. The two ends of `c` narrow evenly from 0.82 to 0.62 |
| Text dots | 0.8 |
| Corner squares: a ring through ±3 from the center with corner radius 1.47, and a solid 3 × 3 with corner radius 0.8 | 1 |
| Small square: a ring through ±2 with corner radius 1.05, and a dot | 0.86 |
| Pattern: a line through each run of dark squares, a dot for a single one | 0.86 |

The corner squares are centered on (3.5, 3.5), (33.5, 3.5) and (33.5, 33.5), and the small one on (6.5, 30.5).

The whole code has one color, `#0b0d12` by default. Another color is allowed if its red, green and blue are each `41` (hex) or less. The background is white.

Show the picture at 225 pixels or more, which is 5 per square.

## 7. Test vectors

[`test/vectors.json`](test/vectors.json) lists addresses with the SHA-256 of their squares: 1369 characters, `1` for dark and `0` for light, row by row from the top left. Together they cover every letter, every pair that sits closer, the gap between groups, and a tie between masks. The `svg` hashes also cover the shifts, but they only apply to this library's own output.

## 8. Checking a scanned code

Anyone can draw a code that shows the letters of one address and contains another. To check a code, draw the correct picture of the address it contains, and compare the text with what the image shows.

The first rule is that a fake must never be reported as genuine. When in doubt, report that the code could not be checked.

- Compare the drawing in the image, not the data after error correction. Error correction hides up to 13 changed bytes, which is enough to redraw a few letters.
- Read every pixel of the text, whatever the size of the image. If only some points are read, other letters can be drawn between them.
- Judge red, green and blue separately. Added up, colors that look very different can have the same brightness.
- Refuse an image if any pixel of the code is transparent or missing.
- Before comparing, line up the picture with the image and give it the same blur.
- Report a match only if the average difference stays small for every text square, and for every ninth of one. This library allows 9% and 20% of the difference between black and white. With squares alone, a letter can be reshaped by moving ink around inside them.
- Report a fake only if many text squares have the opposite color (this library asks for 20), while the rows y = 9, 16 and 23 are blank as they are in every code. Without those blank rows it is an ordinary QR code.
