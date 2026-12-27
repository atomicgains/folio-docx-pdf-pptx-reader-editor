"""Exercise local review and exports on a cold offline page. Only use synthetic files."""
import sys,threading,functools
from pathlib import Path
from zipfile import ZipFile
from io import BytesIO
from pypdf import PdfReader
from xml.etree import ElementTree as ET
from mobile import Server,ThreadingHTTPServer,sync_playwright
out=Path('build/suite')
out.mkdir(exist_ok=True,parents=True)
with ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Server,directory='build')) as server,sync_playwright() as pw:
    threading.Thread(target=server.serve_forever,daemon=True).start()
    engine=getattr(pw,sys.argv[2] if len(sys.argv)>2 else 'chromium')
    b=engine.launch()
    w=int(sys.argv[3]) if len(sys.argv)>3 else 390
    ctx=b.new_context(viewport={'width':w,'height':844},has_touch=True,is_mobile=True,accept_downloads=True)
    p=ctx.new_page()
    p.set_default_timeout(30000)
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)[:120]))
    p.goto(f'http://127.0.0.1:{server.server_port}/phone/',timeout=50000)
    p.get_by_text('Offline ready',exact=True).wait_for(timeout=40000)
    p.wait_for_function('!!navigator.serviceWorker.controller')
    Server.offline=True
    p.reload()
    p.get_by_text('Offline ready',exact=True).wait_for()
    def btn(t):return p.get_by_role('button',name=t,exact=True)
    def tap(t):btn(t).first.tap()
    def label(t):return p.get_by_label(t,exact=True)
    def download(loc):
        with p.expect_download(timeout=45000) as down:loc.first.tap()
        return Path(down.value.path()).read_bytes()
    def check():
        assert p.locator('dialog[open]').last.evaluate('d=>d.scrollWidth<=d.clientWidth+1')
    def shot(name):p.screenshot(path=out/(name+'-'+str(w)+'.png'))
    def save():
        p.locator('.phoneSave:enabled').tap()
        p.get_by_text("Working copy saved on this device.",exact=True).wait_for()
        return download(btn("Download a copy"))
    def picker(s):p.locator('input[aria-label="Choose a file"]').set_input_files(s)
    try:
        for test in [sys.argv[1]]:
            if test=='word':
                tap('Blank document');p.locator('.phoneSave:enabled').wait_for()
                tap('Document tools');tap('Building blocks');check();shot('word')
                label('Edit building block').fill('A good morning.\nPlease call tomorrow.')
                tap('Insert block')
                p.locator('dialog[open]').wait_for(state='hidden')
                tap('Document tools');tap('Compare documents')
                label('Compare with').set_input_files(dict(name='other.txt',mimeType='text/plain',buffer=b'A fine morning.\nPlease call tomorrow.'))
                p.locator('.agDiff').wait_for();check();shot('compare')
                assert p.locator('.agDiff ins').inner_text()=='fine'
                tap('Apply this change');p.locator('dialog[open]').wait_for(state='hidden')
                tap('Document tools');tap('Citations');label('Author').fill('Joy Patel');label('Title').fill('Example');label('Year').fill('2026');tap('Insert citation')
                tap('Document tools');tap('Citations');tap('Insert bibliography')
                tap('Document tools');tap('Building blocks');tap('Insert table')
                p.locator('dialog[open]').wait_for(state='hidden')
                tap('Document tools');tap('Publish and import')
                assert b'fine' in download(btn('Export Markdown'))
                with ZipFile(BytesIO(download(btn('Export EPUB')))) as book:
                    assert book.testzip()==None and book.read('mimetype')==b'application/epub+zip'
                    ET.fromstring(book.read('book.xhtml'))
                label('Paste Markdown').fill('# Checklist\n**Newsletter**')
                tap('Insert Markdown')
                p.locator('dialog[open]').wait_for(state='hidden')
                with ZipFile(BytesIO(save())) as f:
                    tree=ET.fromstring(f.read('word/document.xml'))
                    text=''.join(tree.itertext());print(text[:240])
                    assert tree.find('.//{*}tbl') is not None and 'Owner' in text and 'Newsletter' in text and 'fine' in text and 'Example.' in text and '(Patel, 2026)' in text
            elif test=='slides':
                picker("build/assets/pitch.pptx")
                p.locator('.phoneSave:enabled').wait_for()
                tap('Presenter tools');check();shot('setup')
                tap('Start rehearsal');p.locator('.agFrame img').wait_for()
                p.locator('.agFrame img').evaluate('im=>im.decode()')
                video=btn("Record slides").count()>0
                if video:tap('Record slides')
                tap('Notes');tap('Pen')
                p.locator('.agFrame canvas').tap()
                assert p.locator('.agStage aside').is_visible()
                tap('Black');tap('Resume presentation')
                tap('Next slide');p.locator('.agFrame img[alt="Slide 2"]').wait_for()
                p.locator('.agFrame img').evaluate('im=>im.decode()')
                tap('Loop');label('Auto-advance').select_option('1')
                from playwright.sync_api import expect
                expect(label('Go to slide')).not_to_have_value('1',timeout=20000)
                label('Auto-advance').select_option('0')
                check();shot('stage')
                if video:
                    tap("Stop recording")
                    video_data=download(btn("Save video"))
                    assert len(video_data)>500 and (video_data[:4]==bytes.fromhex("1a45dfa3") or b'ftyp' in video_data[:32])
                    (out/'recording.bin').write_bytes(video_data)
                    print('silent recording',len(video_data))
                tap('Setup')
                p.get_by_role('textbox',name='Slides',exact=True).fill('1-2')
                p.get_by_role('combobox',name='Handout layout').select_option('2notes')
                tap('Create PDF handouts')
                data=download(btn('Download Handouts.pdf'))
                pdf=PdfReader(BytesIO(data))
                assert len(pdf.pages)==1 and 'Slide 2' in pdf.pages[0].extract_text()
                tap('Export PNG slides')
                with ZipFile(BytesIO(download(btn('Download Slide-images.zip')))) as z:
                    assert len(z.namelist())==2 and z.testzip() is None
                tap('Export speaker notes')
                assert b'Slide 2' in download(btn('Download Speaker-notes.txt'))
                tap('Close presenter tools')
                tap('Slide tools, transitions and charts')
                label('Page size for slides').select_option('10,10')
                tap('Resize deck')
                p.get_by_role('dialog',name='Slide tools').wait_for(state='hidden')
                with ZipFile(BytesIO(save())) as deck:
                    size=ET.fromstring(deck.read('ppt/presentation.xml')).find('{*}sldSz')
                    assert size.get('cx')==size.get('cy')=='9144000'

            elif test=='pdf':
                picker('build/Layered sample.pdf')
                p.locator('.pdfTop .sign:not([disabled])').wait_for(timeout=20000)
                def openTool(name):
                    tap('PDF tools (Ctrl+K)')
                    p.get_by_role("button",name=name,exact=False).first.tap()
                def finish(filename):
                    tap('Create copy')
                    p.locator('dialog[open] button.primary').filter(has_text="Download").wait_for(timeout=15000)
                    check()
                    data=download(btn('Download '+filename))
                    tap('Close PDF tools')
                    print('Verified download',filename,len(data),flush=True)
                    return data
                openTool('Headers and footers')
                p.get_by_label('Pages (1 to 2)').fill('2')
                assert 'Page 2 of 2' in p.locator('dialog[open] .agDiff').inner_text()
                shot('headers')
                pdf=PdfReader(BytesIO(finish('Stamped-copy.pdf')))
                assert len(pdf.pages)==2 and 'Page 2 of 2' in pdf.pages[1].extract_text() and 'Page 1 of 2' not in pdf.pages[0].extract_text()
                openTool('Bates numbering')
                p.get_by_label('Starting number').fill('748')
                pdf=PdfReader(BytesIO(finish('Stamped-copy.pdf')))
                assert 'CASE-000749' in pdf.pages[1].extract_text()
                openTool('Watermark')
                p.get_by_label('Label text').fill('REVIEW')
                data=finish('Stamped-copy.pdf')
                assert 'REVIEW' in PdfReader(BytesIO(data)).pages[0].extract_text()
                openTool('Compare PDFs')
                label('Second PDF').set_input_files(dict(name='other.pdf',mimeType='application/pdf',buffer=data))
                tap('Compare files')
                diff=download(btn('Download PDF-comparison.txt')).decode();print(diff[:300],flush=True)
                assert 'REVIEW' in diff and 'changed preview' in diff
                tap('Close PDF tools')
                openTool('Compress PDF')
                flat=PdfReader(BytesIO(finish('Compact-copy.pdf')))
                assert len(flat.pages)==2 and len(flat.pages[0].images)==1
                openTool('Export page images')
                with ZipFile(BytesIO(finish('Page-images.zip'))) as z:assert z.testzip()==None and len(z.namelist())==2
                openTool('Export PDF text')
                assert b'Schedule' in finish('PDF-text.txt')
                openTool('Accessibility check')
                assert b'Structure tree' in finish('PDF-accessibility.txt')
                openTool('Export to Excel')
                with ZipFile(BytesIO(finish('PDF-lines.xlsx'))) as z:
                    assert b'Schedule' in z.read('xl/worksheets/sheet1.xml')
                openTool('Export to Word')
                word=finish('PDF-text.docx')
                with ZipFile(BytesIO(word)) as z:
                    assert b'Schedule' in z.read('word/document.xml')
                openTool('Export to PowerPoint')
                deck=finish('PDF-slides.pptx')
                with ZipFile(BytesIO(deck)) as z:
                    assert 'ppt/slides/slide2.xml' in z.namelist() and z.testzip()==None
                    for name in z.namelist():
                        if name.endswith(('.rels','.xml')):ET.fromstring(z.read(name))
                for ext,data,selector in [('pptx',deck,'.pptx-surface__stage'),('docx',word,'.docx-page')]:
                    p.reload()
                    p.get_by_text('Offline ready',exact=True).wait_for()
                    picker(dict(name='reopen.'+ext,mimeType='application/octet-stream',buffer=data))
                    p.locator(selector).first.wait_for(timeout=15500)
                    p.locator('.phoneSave:enabled').wait_for()
                    if ext=='pptx':assert 'of 2' in p.locator('.slideName small').text_content()
                    shot('reopen-'+ext)

            else:raise ValueError('Choose word, slides or pdf')
            assert not errors,errors
            print(engine.name,test,'PASS',flush=True)
    except Exception:
        shot('failure');print(errors,p.locator('body').inner_text()[-700:]);raise
    finally:
        b.close();server.shutdown()
