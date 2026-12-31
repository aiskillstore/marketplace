# Instagram facts for carousels (with sources)

Checked 2026-11-11; rows marked * checked 2026-12-24. Instagram changes these rules: when the
user's app differs, trust the app.

| Fact | Detail | Source |
| --- | --- | --- |
| Slides per carousel | "You can share a post with up to 20 photos and videos as a single post, also known as a carousel" | https://help.instagram.com/269314186824048 |
| One shape per post | "the orientation you choose (square, portrait or landscape) affects all of the photos or videos in your post" | same page |
| Width | uploaded "up to a width of 1080 pixels" | https://help.instagram.com/1631821640426723 |
| Shapes kept | "between 1.91:1 and 3:4 (a width of 1080 pixels with a height between 566 and 1440 pixels)"; others are cropped | same page |
| Hashtags | "You can use up to 5 tags on a post." Caption and comments count together | https://help.instagram.com/351460621611097 |
| Caption * | up to 2,200 characters and 20 @mentions | https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media |
| Alt text * | up to 1,000 characters per picture | same page |
| Adding alt text | per photo when posting (Accessibility or Advanced settings), or later with Edit | https://help.instagram.com/503708446705527 |
| Search | "put keywords and hashtags in the caption, not the comments" | https://about.instagram.com/blog/announcements/break-down-how-instagram-search-works/ |
| Profile grid * | shows posts cropped to 3:4 around the centre. Reported by trade press, no official page found | https://www.socialmediatoday.com/news/instagram-rolls-out-vertically-aligned-profile-grid/737777/ |
| Posting through a tool * | Meta's interface for scheduling tools takes JPEG up to 8 MB and lists shapes from 4:5 to 1.91:1, so a tool may convert the PNGs or refuse 3:4. The app takes both | the ig-user/media page above |

## Which size

- **1080x1350 (4:5)**: the default. The grid cuts about 34 px off each side of the cover, so the
  checker keeps the cover's text 58 px from the sides.
- **1080x1440 (3:4)**: the tallest shape Instagram keeps, and the grid shows the cover whole.
- **1080x1080 (1:1)**: only when asked. The grid cuts 135 px off each side of the cover.
