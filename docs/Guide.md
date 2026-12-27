# Atomic Gains Docs 3.10 user guide

## Get started

**Windows.** Run the Atomic Gains Docs executable from a permanent folder. The GitHub download is named `Atomic-Gains-Docs-3.10-Windows-x64.exe`. Windows x64 needs the Edge WebView2 Runtime and .NET Framework 4.8. A local build may show an unknown-publisher warning. Check its origin and checksum first. If Atomic Gains Docs is already installed, launch it from Start. Close earlier versions after saving your work.

**Mac.** In the Apple menu choose About This Mac. Choose the Apple silicon ZIP for an Apple chip such as M1 or later, or the Intel ZIP for an Intel processor. Transfer the ZIP intact to the Mac. Double-click the ZIP in Finder and drag Atomic Gains Docs.app to Applications. Open it from Applications. macOS 13 or newer is required.

The Mac build is ad hoc signed and has no Apple notarization. macOS may block the first launch. Verify the source and checksums before deciding whether to use [Apple’s instructions for an unverified developer](https://support.apple.com/en-us/guide/mac-help/mh40616/mac). Never disable Gatekeeper or ignore a malware warning. A managed Mac may require an administrator. The release checks launch each package on its native processor. Local installation and Gatekeeper policies can differ.

## iPhone and Android

1. Open [Atomic Gains Docs Mobile](https://atomicgains.github.io/folio-docx-pdf-pptx-reader-editor/) online. Use Safari’s **Share → Add to Home Screen** on iPhone. In Chrome on Android choose **Add to Home screen** or **Install app**.
2. Launch the installed icon online and wait for **Offline ready**. Installation needs approximately 99 MiB of app assets plus space for documents. Browser storage may be reclaimed. Reconnect if the status changes.
3. Tap **Open a file**, select a downloaded DOCX, PPTX or PDF up to 24 MiB, or start from a template. Swipe toolbars horizontally to see more controls. The keyboard button opens a native text area for inserting document text or editing speaker notes. Tap **Apply text** to commit.
4. Tap **Save**, then **Download a copy** or **Share or save to Files** when available. The file you originally selected stays unchanged. Keep an exported copy outside Atomic Gains Docs. Browser storage and recovery drafts can disappear when site data is cleared or storage is low. Remove individual working copies from the home screen.

Under **On this device**, tap **…** beside a file for **File options**. Download the current file, download the previous version or choose **Open previous as a copy**. Saving that restored copy creates another file. A recovery draft keeps your last manual save available. Each document can have one previous version. Deleting the item removes both versions from the browser.

If two windows save different changes, the later window keeps a separate file marked **(conflict copy)**. Compare the documents before removing either one. An older copy can contain information you removed from the latest version.

The phone version is a web app. It cannot set itself as your phone’s default file handler. Use the desktop app for native file associations. Offline access requires a browser that supports service workers.

## Set as default editor

Open **Settings → Windows integration** to see the current Windows apps. A check mark means Windows points to this Atomic Gains Docs executable. **Another copy** means Windows opens a different Atomic Gains Docs executable, which may be older. The list refreshes when you switch back from Windows Settings.

**Mac.** Select a sample file in Finder and press ⌘I. Under **Open with**, choose Atomic Gains Docs, click **Change All**, then confirm. Repeat for .docx, .pptx and .pdf as desired. See [Apple’s guide](https://support.apple.com/en-us/guide/mac-help/mh35597/mac).

**Windows.** On Atomic Gains Docs Home choose **Set as default editor**. Choose Atomic Gains Docs in Windows Default apps for each type you want. You can also right-click a file, choose **Open with → Choose another app → Atomic Gains Docs → Always**. Registration leaves your existing defaults alone until you choose a new one.

## Open and save

Choose Open file or press Ctrl+O on Windows or ⌘O on Mac. Select one or more local files. Download cloud-only placeholders before going offline. Atomic Gains Docs uses one window per document. The logo returns you to Home in another window.

| Task | Windows | Mac |
| --- | --- | --- |
| Open | Ctrl+O | ⌘O |
| Save | Ctrl+S | ⌘S |
| Save a separate copy | Ctrl+Shift+S | ⌘Shift+S |
| Print | Ctrl+P | ⌘P |
| Find | Ctrl+F | ⌘F |
| Replace in documents and slides | Ctrl+H | ⌘Option+F |
| Undo | Ctrl+Z | ⌘Z |
| Close this window | Ctrl+W | ⌘W |
| Get help | F1 | F1 or Fn+F1 |

## Document tools

In Word open **Tools** or **Document tools** at the bottom. Swipe the bottom row sideways on a phone. Choose **Outline** to jump to a heading or insert a table of contents.

- **Compare documents** checks the body text against another DOCX, Markdown or plain text file, up to 24 MB. Review additions and deletions with Previous and Next change. Save a text report. With both comparison options off, enter a reviewer name and click **Download tracked changes**. The new Word file contains body text and real insertions and deletions. Reviewers can accept or reject them. It omits source styling, images, comments and blank paragraphs. Deleted text and your reviewer name are visible to recipients. With both options off, you can apply one unambiguous, single-paragraph replacement at a time. The open file changes only when you choose Apply. Check formatting and use Undo if necessary.
- **Building blocks** inserts an editable meeting agenda, project brief, email, checklist, decision record or research notes. Insert a table with column headings for a project, review, decision or meeting.
- **Citations** prepares basic plain-text references in APA, MLA or Chicago style. Enter author, title, year, publisher and URL. Add sources as you go. Use **Save sources** to keep your list as a JSON file. **Import sources** merges it into this session, skipping identical entries. The combined list can contain 200 sources. Citations and bibliographies in the document are plain text. Keep the list separately. Verify punctuation, names and italics.
- **Change text** operates on a selection. Try title, sentence, upper or lower case, sorting, removing duplicate lines or cleaning up spacing. Preview it first. Replacing as plain text can remove mixed formatting.
- **Symbols and dates** inserts a character or calendar date. **Read aloud** uses an installed voice when the browser can verify it runs on the device.
- **Publish and import** inserts simple Markdown headings, bold, italic, strikethrough and bullets. Export a text-based EPUB or Markdown file with headings. Review notes, headers and footers before sharing. These exports omit pictures, page layout and rich formatting.

## PowerPoint presentations

Choose **Blank slides** or **Project update** on Home, or open an existing PPTX file.

1. Double-click text on a slide to edit it. Select an object to expose its formatting controls. Drag it to move it and use the handles to resize it.
2. Use **Insert** for text boxes, pictures, shapes or tables. Use **Arrange** for alignment and stacking. Use **New slide** or the duplicate button to extend the deck.
3. Drag thumbnails to change the order. Right-click a thumbnail for more actions. Use the grid control for the slide sorter. Write speaker notes in the panel below the canvas.
4. Open the sliders icon beside Find for **Slide tools**. Insert a chart, set an effect and timing on the current slide or all slides, or skip a slide in presentation mode.
5. Click **Present** to begin at the current slide, or use the Slide Show menu to start at the beginning. Use the arrows to advance and Escape to finish.
6. Save an editable .pptx with Save As. The image button exports one slide to PNG. The PDF button exports all slides as images without notes or animations. Hidden slides are included. Check the exported file before sharing.

Choose **Presenter tools** for a timed rehearsal or a custom range such as 1, 3-5. Hidden slides are excluded by default. Use arrows to navigate, N to see speaker notes and the next slide, P for the pen, E to erase, L for a laser, and B or W to blank the screen. Notes are visible on the editor display. On devices with Picture in Picture, **Audience view** opens a floating window for just the slide, laser and ink. Move that window to the audience screen and check it before presenting. **Black** or **White** blanks both views. Select a pen color and choose **Save slide with ink** to download an annotated PNG before changing slides. Ink clears on slide changes. Auto-advance can loop. Use regular Present for animations.

On devices with supported video recording, **Record slides** captures just the slide pictures, pointer and temporary ink. Choose **Stop recording** and **Save video** before leaving. The video is silent and excludes the camera, microphone and notes. Files use WebM or MP4 depending on the device. Record in short parts, up to about 24 MB on phones or 96 MB on desktop.

**Timings** saves a tab-separated text report. **Setup** shows the most recent rehearsal while Presenter tools stays open. Time accumulates across repeated visits. Pause excludes breaks. Reset clears the running totals and pauses. A blank screen alone does not pause the timer.

Select US Letter or A4 for PDF handouts. Choose slides per page, optional notes or ruled writing space, and orientation. Notes are included only when requested. Check the page range before sharing. Use **Export PNG slides** for a ZIP or **Export speaker notes** for text.

**Slide tools** also has object animations, deck sizes including portrait and square, and numbers, dates and footer controls for layouts with matching placeholders.

Atomic Gains Docs supports common PowerPoint features. Layout masters, diagrams, media, unusual fonts, effects, transitions and embedded charts can behave differently. Very long decks may need to be split for image-based printing. Keep the original when working with complex files.

## PDF tools and saved signatures

Open a PDF and choose **Sign → New signature**. Give the mark a name. Draw it, type it or import a PNG, JPEG or single-page PDF. Add initials if needed and click Save. Select the saved mark, click a field or page, then move and resize it. Use Save as for a separate signed copy.

Saved marks stay on this machine, encrypted through Windows Data Protection or the Mac Keychain. A person using your unlocked account may be able to use them. Delete libraries in the Sign panel. Removing a library leaves earlier signed copies and backups intact. A placed mark can be copied. It does not prove the signer's identity, certify the file or prevent later changes. Editing a previously certified PDF can invalidate its signature.

Click a field to fill an interactive form. Use Add text for a scanned or flat form. Select one word or a single line and choose Replace text to remove the old content in that rectangle and fit a replacement. This clears PDF undo history and can affect nearby artwork. Simple backgrounds and standard Latin text work best. Paragraphs do not reflow.

Choose **Tools** or press Ctrl+K on Windows or ⌘K on Mac. Combine PDFs, split at page boundaries, extract ranges, export a PNG or edit properties.

Under **Tools**, choose **Headers and footers**, **Bates numbering** or **Watermark**. Select pages, position, color and size. A separate PDF keeps all pages and marks only those you selected. Apply any redactions before exporting. Check forms, signatures, fields and protection in the exported copy.

**Image watermark** places a JPEG or PNG on the selected pages. Choose a position, size, rotation and opacity. The image fits inside the visible area with a quarter-inch inset. Use images up to 8 MB and 16 megapixels.

**Bates numbering** can continue across files. Expand **Continue numbering across PDFs** and add up to ten PDFs. Use **Move up** to put them in order. The range applies to your open file. Every page of each additional file is numbered. The ZIP contains numbered copies in order and a text index of number ranges. The combined batch must fit the file size limit. Use original unsigned files.

**Print check** reports visible sizes, rotation, bleed beyond trim, font resources with no embedded file, image color spaces and annotations. Check the final proof with your printer. **Set title and language** saves a separate copy with a document title or a language tag such as en-US. These settings help reading software but do not add structure tags.

**Compare PDFs** checks text and downscaled previews by page number. Page insertions can change every later comparison. **Accessibility check** flags missing titles, language, document structure and pages with no text. Review reading order, descriptions and contrast yourself.

Export PDF text to DOCX as editable paragraphs, XLSX as indexed text lines, or plain text. For Excel, keep one cell per line or split at tabs, two or more spaces, commas, semicolons or vertical bars. Check the result against the PDF. Separators inside quotes count too. Exports allow 24 text columns plus page and line numbers. Run OCR first on scans. **Export to PowerPoint** places each page as a single picture. **Export page images** saves a ZIP of PNGs or JPEGs. **Compress PDF** turns selected pages into JPEG images. It can reduce scans but removes interactive fields, text search, links and bookmarks. A small text PDF may get bigger.

**Advanced PDF** opens the current PDF, including edits, in a separate local PdfCraft workspace. Use it for layered files, attachments, document inspection, bookmarks, protection, detailed OCR review, multiple tabs and other advanced tools. On smaller screens use landscape and scroll the workspace. Use **File → Save** inside the workspace and then **Download PDF** in the Atomic Gains Docs bar. Confirm the copy has been saved before choosing **Back to Atomic Gains Docs**. Your regular Atomic Gains Docs document stays open separately. Advanced edits are not included in its recovery draft.

**Recognize text** reads English scans offline. Enter page numbers or ranges, choose **All pages**, select several PDFs or choose a desktop folder. Use the cleanup and rotation options to prepare scans. Save the searchable PDF or ZIP. Check the recognized text and download a corrected text file if needed. Exported images and searchable copies lose interactive elements and may lose password protection. See [PDF tools and limits](PDF-tools.md).

Annotate, draw, add stamps or insert images from the toolbar. Use Pages for page insertion, merging, rotation, duplication, extraction, reordering and deletion. Apply redactions before saving a separate copy and checking the result. Backups can contain the original sensitive information.

## Word documents

Choose a template or create a blank document. Use Insert for pictures, tables and links. F9 toggles focus mode. Use the page indicator to jump to a page. File includes page setup, PDF export and a plain-text copy. Check page breaks when fonts differ.

**Word count** stays in the bottom bar. Tap the number of words or choose **Tools → Word count**. Select text first to compare its statistics with the whole document. Atomic Gains Docs counts letters and numbers joined by internal apostrophes or hyphens as one word. Counts can differ from Word, especially for languages without spaces.

**Spelling** automatically underlines likely errors after you pause typing. Click the indicator or press F7 to review suggestions, add words to your local dictionary, change between UK and US English, or turn automatic checking off. The count covers all detected matches. The first 1,500 marks are drawn for responsiveness. This check covers Word documents. Phone text-entry fields can also use the device keyboard’s spelling features.

## Insert a picture

Click in the main document where the picture belongs. Use **Picture** or **Insert → Image** and pick a PNG, JPEG, GIF or TIFF. On a phone, use the picture button at the bottom. Select any picture later and choose **Picture layout**.

- **Full page** fills all four edges of the current page, including the margins. **Inside margins** fills the area between the margins. Both use this section’s paper size and orientation. The picture stays with its anchor paragraph as the document reflows.
- **Stretch to fit** keeps the entire picture but can distort it. **Crop to fill** trims the edges evenly and keeps the original proportions. The picture sits behind text by default. **In front of text** can cover existing writing.
- **In line with text** moves like a character. **Square**, **Tight**, **Through**, **Text on left** and **Text on right** let text flow around a picture. Tight and Through may resemble Square without a custom wrap outline. **Top and bottom** keeps both sides clear.
- Use a body paragraph outside a table for page fills. Click an exposed edge to select a background. Use **Undo** to remove a newly inserted picture. A printer needs borderless printing support to reach the physical paper edges.

## AI Writing Checker

**Start with text.** Choose **AI Writing Checker** on the Atomic Gains Docs home screen. Paste or type an English draft and choose **Check draft**. To check part of it, highlight that passage and choose **Check selection**. **Open .txt or .md** reads a local UTF-8 text or Markdown file and checks it immediately.

**Start with a document.** In Word, use the status bar or **Tools → AI Writing Checker**. In the regular PDF viewer and slide editor, use the top toolbar. Swipe the toolbar sideways on a small screen. Highlighting text before opening the checker starts with **Selected text**. Without a selection it reads the whole file. The source menu switches between the two.

### Understand the report

Pattern Check 3.3 combines three signals. Wording uses individual words and word pairs. Style examines common words and abstract word forms. Rhythm examines sentence lengths, repetition and punctuation. Their underlying values are weighted 56%, 14% and 30% before conversion to a score. Averaging the displayed rounded numbers will give a different result.

- Expand **Which word pairs affected the score?** to see examples in both directions. Longer drafts also have separate passage scores.
- **Structure and punctuation** lists every match in groups of 20. Choose **Review** to highlight an example. In a whole-document Word report, the paragraph link selects the original text. These counts and editing suggestions are independent of the model score.
- **Copy scores** copies numerical readings, labels and counts. The file name, phrases and excerpts stay out of the report.

### Try a revision

1. Choose an example under **Test a wording change** or highlight words in the text panel and choose **Test wording**.
2. Edit **Replacement wording** to see the revised score for the entire sample and which component moved most. Check that the change is accurate and reads naturally.
3. **Apply to draft** updates a working copy. **Undo** reverses an applied edit. Typing directly into the draft clears the edit history. Your source document stays unchanged. **Copy draft** before closing if you want to keep a revision.
4. For a different version, choose **Compare drafts** to hold the current score. Paste or import another draft and check it. The difference is measured in points. Closing clears the draft and comparison.

| Score | Interpretation |
| --- | --- |
| 1–30 | Weak resemblance to the AI writing patterns in the training examples |
| 31–69 | Inconclusive |
| 70–99 | Strong resemblance |

**A score of 87 does not mean that 87% of the text was generated by AI.** The scale measures resemblance. It cannot prove authorship, detect plagiarism or predict another service’s verdict. Human writing can score high and edited AI output can score low. Never use a score alone to penalise someone.

Use English prose of at least 80 counted words, ideally 250 or more. The model counts English word tokens independently of Word count. Numbers, links and some formatting do not count towards the minimum. Very repetitive samples, sparse English and other languages can yield no score or misleading results. Short selections can still show editorial suggestions and punctuation patterns. Checks are limited to 160,000 characters. For a longer file, select a passage at a time.

Whole-file checks read accepted Word text, slide text and speaker notes, or copy-permitted PDF text. For a slide selection, highlight the words inside a text box. Use **Tools → Recognize text** on image-only PDFs and open the searchable copy first. Images and separate chart data are outside the text analysis. No text goes to a detection service.

## Word Stats

If “a few minutes later” keeps turning up in your draft, **Word Stats** shows how many times you wrote it and where. It counts the words and phrases in your own writing, including common words like “the” and “and”. It works offline.

1. Open **Tools → Word Stats** or choose **Word Stats** on the bottom bar in Word. In the PDF and slide editors, use the top toolbar. Swipe the bar sideways on a narrow screen.
2. To check one passage, highlight it before opening the tool. Switch from **Selection** to **Document** to compare with the full file.
3. Read the four lists side by side or tap a length on a phone. **1 word**, **2 words**, **3 words** and **4+ words** each show up to 100 entries, most frequent first. The last list combines all lengths from four words up. Only entries used at least twice appear. For equal counts, longer phrases come first, then alphabetical order.
4. Select an entry to see it in context. The arrows move through its first 12 examples, even when the count is higher. In a whole Word document, **Go to text** selects that passage for editing. Reopen the tool to refresh the counts after editing.
5. Use **Filter phrases** or **A to Z** to search or reorder the listed results. **Copy report** gives you a table of lengths, phrases and counts, including the full text of abbreviated rows.

Capitalization and extra spaces do not affect the counts. Internal apostrophes and hyphens stay within a word. Other punctuation and separate text blocks end a phrase. Overlaps count, so “go go go” contains “go go” twice. Links beginning with http, https or www and email addresses are skipped. The word total can differ from **Word count**.

Word uses accepted paragraph text. Slides include speaker notes, hidden slides and tables. PDFs need selectable text and permission to copy. For scans, recognize text first and reopen the searchable PDF. For very large files, check a selection at a time. A report can process up to 750,000 words, eight million text characters or 150,000 text blocks, whichever comes first.

## AI phrases

In a Word document, click **AI phrases** beside **Word Stats** at the bottom of the window, or choose **Tools → AI phrases**. In the slide editor and the regular PDF viewer, use **AI phrases** in the top toolbar. On a small screen, swipe the toolbar sideways if needed.

Atomic Gains Docs checks the current text against 627 English phrases on your device. It shows how often each appears, grouped into **1 word**, **2 words**, **3 words** and **4 words**. Five longer entries have their own section when found. On phones, tap a length to switch columns. Each column starts with the most frequent phrase. You can sort alphabetically or filter the results.

Choose a phrase to see it in context. The arrows step through up to 12 examples per phrase. The counts include every match. In Word, **Go to text** selects the passage for editing. If you selected text before opening the report, switch **Document** to **Selection** to check just that excerpt. Reopen the report after an edit to count again.

**Copy report** copies the filtered results as a table you can paste into a spreadsheet. It includes word length, phrase and number of uses. Document excerpts stay out of the table.

- Capitalization, extra spaces and curly apostrophes do not change a match. A hyphenated word counts as one word. Punctuation separates phrases.
- A single sentence can match more than one entry. For example, “take a deep dive” counts toward both “take a deep dive” and “deep dive”. Repeated dictionary entries only count once.
- Word uses the editor’s accepted paragraph text. PowerPoint includes slide text, tables, hidden slides and speaker notes. Images and text in separate chart data are outside the analysis.
- PDFs use the selectable text layer where copying is allowed. Reading order and line breaks can affect the results. For scans, use **Tools → Recognize text** and reopen the searchable PDF. Check any OCR errors before relying on the counts.

Writers commonly use these phrases. A match cannot establish whether a person or an AI wrote something. The report makes no changes to the file.

## Local storage and recovery

Atomic Gains Docs tries to save a draft when it moves into the background. A phone can suspend the app before it finishes. Save important edits explicitly and download a file outside the browser.

On desktop, Atomic Gains Docs snapshots changed documents about every 15 seconds. After an interruption, choose **Saved copies** on Home. Open the desired version and choose Save As. Discarding changes on close removes that session's recovery copy. Atomic Gains Docs keeps up to five earlier versions per document and 100 previous versions overall. Recovery is best effort. Save work regularly.

**Settings → Storage folder** opens the local profile. Clearing the recent list leaves files and backups intact. Recovery files, previous versions and recent paths are ordinary local data. Protect your computer account and use disk encryption when handling sensitive information.

The limit is 64 MiB per input or saved document. Use standard .docx, .pptx and .pdf files. Older binary Office formats, encrypted Office documents and macro-enabled files are unsupported. Some PDFs have passwords or restrictions. Start with a copy of anything important.
