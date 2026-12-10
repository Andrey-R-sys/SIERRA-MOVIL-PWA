"""Aplica la portada proporcionada y genera la copia editable del reporte."""
from pathlib import Path
from zipfile import ZipFile
from copy import deepcopy
import re
from io import BytesIO
from lxml import etree
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.section import WD_SECTION_START
from docx.enum.style import WD_STYLE_TYPE
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import ImageReader
from pypdf import PdfReader, PdfWriter

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'reporte'
SOURCE=Path(r'C:\Users\JOSEC\Desktop\PORTADA.docx')
if not SOURCE.exists(): SOURCE=OUT/'PORTADA_SIERRA_MOVIL.docx'
W='http://schemas.openxmlformats.org/wordprocessingml/2006/main'
ns={'w':W}
students=['Oliver Edson Montes Rodríguez','José Cruz Ramírez Fortanel','Andrey Romero Rivera']
with ZipFile(BytesIO(SOURCE.read_bytes())) as original:
    background=original.read('word/media/image1.png')
    root=etree.fromstring(original.read('word/document.xml'))
    for paragraph in root.xpath('//w:body/w:p',namespaces=ns):
        text=''.join(paragraph.xpath('.//w:t/text()',namespaces=ns))
        replacement=None
        if 'Seguridad en las' in text: replacement='Proyecto final PWA Sierra Móvil'
        elif '9vo Cuatrimestre' in text: replacement='10mo Cuatrimestre'
        elif 'INGENIERIA EN' in text: replacement='INGENIERÍA EN DESARROLLO Y GESTIÓN DE SOFTWARE'
        elif text.strip()=='ALUMNO': replacement='ALUMNOS'
        elif 'T.S.U JOSE' in text: replacement='\n'.join(students)
        elif 'Juan Ibarra' in text: replacement='Daniel Martínez Trejo'
        elif 'MAYO DE 2026' in text: replacement='DICIEMBRE DE 2026'
        if replacement is not None:
            runs=paragraph.findall(qn('w:r'))
            run=runs[0] if runs else etree.SubElement(paragraph,qn('w:r'))
            for node in list(paragraph):
                if node.tag==qn('w:r') and node is not run:paragraph.remove(node)
            for node in list(run):
                if node.tag!=qn('w:rPr'):run.remove(node)
            for i,line in enumerate(replacement.split('\n')):
                if i:etree.SubElement(run,qn('w:br'))
                etree.SubElement(run,qn('w:t')).text=line
            if '\n' in replacement:
                props=run.find(qn('w:rPr'))
                if props is None:props=etree.SubElement(run,qn('w:rPr'))
                size=props.find(qn('w:sz'))
                if size is None:size=etree.SubElement(props,qn('w:sz'))
                size.set(qn('w:val'),'25')
    cover=OUT/'PORTADA_SIERRA_MOVIL.docx'
    with ZipFile(cover,'w') as target:
        for entry in original.infolist():
            target.writestr(deepcopy(entry),etree.tostring(root,xml_declaration=True,encoding='UTF-8',standalone=True) if entry.filename=='word/document.xml' else original.read(entry.filename))

doc=Document(cover)
section=doc.add_section(WD_SECTION_START.NEW_PAGE)
section.top_margin=section.bottom_margin=Inches(.7)
section.left_margin=section.right_margin=Inches(.65)
section.header.is_linked_to_previous=False
section.footer.is_linked_to_previous=False
for name,size,bold in [('SierraBody',10.5,False),('SierraTitle',23,True),('SierraHeading',17,True),('SierraCell',9,False),('SierraCaption',10,False)]:
    style=doc.styles.add_style(name,WD_STYLE_TYPE.PARAGRAPH)
    style.font.name='Arial';style.font.size=Pt(size);style.font.bold=bold;style.font.color.rgb=RGBColor(0,0,0)
    style.paragraph_format.space_after=Pt(8 if name!='SierraCell' else 3)
    style.paragraph_format.line_spacing=1.15
    if name in ['SierraHeading','SierraTitle']:style.paragraph_format.keep_with_next=True
header=section.header.paragraphs[0];header.style='SierraCaption';header.text='Sierra Móvil  |  Proyecto integrador como PWA'
footer=section.footer.paragraphs[0];footer.style='SierraCaption';footer.alignment=WD_ALIGN_PARAGRAPH.RIGHT
footer.add_run('Sierra Móvil · Página ')
field=OxmlElement('w:fldSimple');field.set(qn('w:instr'),'PAGE');footer._p.append(field)
lines=(OUT/'REPORTE_FINAL_PWA_SIERRA_MOVIL.md').read_text(encoding='utf-8').splitlines()
i=0
while i<len(lines):
    line=lines[i].strip()
    if not line:i+=1;continue
    if line.startswith('| '):
        rows=[]
        while i<len(lines) and lines[i].strip().startswith('|'):
            values=[x.strip() for x in lines[i].strip().strip('|').split('|')]
            if not all(re.fullmatch(r':?-+:?',v) for v in values):rows.append(values)
            i+=1
        table=doc.add_table(rows=0,cols=len(rows[0]));table.autofit=False
        table.width=Inches(7.2)
        for row_index,values in enumerate(rows):
            cells=table.add_row().cells
            for cell,value in zip(cells,values):
                cell.paragraphs[0].style='SierraCell';cell.paragraphs[0].text=value
                props=cell._tc.get_or_add_tcPr();borders=OxmlElement('w:tcBorders')
                for side in ['top','left','bottom','right']:
                    item=OxmlElement('w:'+side);item.set(qn('w:val'),'single');item.set(qn('w:sz'),'4');item.set(qn('w:color'),'D9D9D9');borders.append(item)
                props.append(borders)
                if row_index==0:
                    shade=OxmlElement('w:shd');shade.set(qn('w:fill'),'E5F3F1');props.append(shade)
                    for run in cell.paragraphs[0].runs:run.bold=True
            if row_index==0:table.rows[0]._tr.get_or_add_trPr().append(OxmlElement('w:tblHeader'))
        continue
    if line.startswith('# '):doc.add_paragraph(line[2:],style='SierraTitle')
    elif line.startswith('## '):
        p=doc.add_paragraph(line[3:],style='SierraHeading');p.paragraph_format.page_break_before=True
    elif line.startswith('!['):
        match=re.match(r'!\[(.*?)\]\((.*?)\)',line)
        if match:
            image_path=OUT/match.group(2)
            width,height=ImageReader(str(image_path)).getSize();factor=min(6.9/width,6.7/height)
            p=doc.add_paragraph();p.alignment=WD_ALIGN_PARAGRAPH.CENTER
            p.add_run().add_picture(str(image_path),width=Inches(width*factor),height=Inches(height*factor))
    else:doc.add_paragraph(line,style='SierraBody')
    i+=1
doc.save(OUT/'REPORTE_FINAL_PWA_SIERRA_MOVIL.docx')

# Reutiliza la imagen original de la portada, sin alterar su diseño.
pdfmetrics.registerFont(TTFont('CoverArial','C:/Windows/Fonts/arial.ttf'))
pdfmetrics.registerFont(TTFont('CoverBold','C:/Windows/Fonts/arialbd.ttf'))
cover_pdf=ROOT/'tmp/portada/portada.pdf';cover_pdf.parent.mkdir(parents=True,exist_ok=True)
c=canvas.Canvas(str(cover_pdf),pagesize=(612,792))
c.drawImage(ImageReader(BytesIO(background)),25,16,width=591.61,height=764.09,mask='auto')
def center(text,y,size=16,bold=False):
    c.setFont('CoverBold' if bold else 'CoverArial',size);c.drawCentredString(325,y,text)
center('ACTIVIDAD',617,14)
center('Proyecto final PWA Sierra Móvil',576,18,True)
center('10mo Cuatrimestre',527,16)
center('INGENIERÍA EN DESARROLLO',474,16,True)
center('Y GESTIÓN DE SOFTWARE',451,16,True)
center('ALUMNOS',389,14)
for index,name in enumerate(students):center(name,359-index*21,12.5,True)
center('PROFESOR',268,14)
center('Daniel Martínez Trejo',231,18,True)
c.setFont('CoverArial',12);c.drawRightString(560,137,'JALPAN DE SERRA, QRO.');c.drawRightString(560,111,'DICIEMBRE DE 2026')
c.save()
report=OUT/'REPORTE_FINAL_PWA_SIERRA_MOVIL.pdf'
writer=PdfWriter();writer.append(str(cover_pdf))
body=PdfReader(str(report))
start=1 if 'ACTIVIDAD' in body.pages[0].extract_text() else 0
writer.append(body,pages=(start,len(body.pages)))
with report.open('wb') as stream:writer.write(stream)
print('PDF con portada y Word editable generados')
