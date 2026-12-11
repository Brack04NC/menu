"""Regenerate local WebP variants, brand assets, stable QR and printable menus."""
import json,sys,math,html
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont,ImageOps
from reportlab.graphics.barcode.qr import QrCodeWidget
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import SimpleDocTemplate,Paragraph,Spacer,Table,TableStyle,KeepTogether,PageBreak,KeepInFrame
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4,A5
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader

project=Path(__file__).resolve().parents[1]
fonts=project/'assets/fonts'
for name,file in [('MenuSans','DejaVuSans.ttf'),('MenuBold','DejaVuSans-Bold.ttf'),('MenuSerif','DejaVuSerif.ttf')]:
 pdfmetrics.registerFont(TTFont(name,str(fonts/file)))
pdfmetrics.registerFontFamily('MenuSans',normal='MenuSans',bold='MenuBold',italic='MenuSans',boldItalic='MenuBold')
data=json.loads(Path(sys.argv[1]).read_text());out=Path(sys.argv[2]);originals=Path(sys.argv[3]);s=data['site'];out.mkdir(parents=True,exist_ok=True)
ink=s['branding']['light']['ink'];muted=s['branding']['light']['muted'];accent=s['branding']['light']['accent'];paper=s['branding']['light']['paper']
loc=lambda v,lang:v.get(lang,v.get('it','')) if isinstance(v,dict) else (v or '')
esc=lambda v:html.escape(str(v or '')).replace('\u2011','-')

for filename in data['photos']:
 file=originals/filename
 try:
  with Image.open(file,formats=['WEBP']) as original:
   image=ImageOps.exif_transpose(original).convert('RGB')
 except (OSError,ValueError) as error:
  raise SystemExit(f'Immagine WebP non leggibile: {filename} ({error})') from error
 for width in [480,960,1536]:
  target=image.copy();target.thumbnail((width,math.ceil(width*image.height/image.width)),Image.Resampling.LANCZOS);target.save(out/(file.stem+'-'+str(width)+'.webp'),'WEBP',quality=80,method=6)
 # Stable filename for semantic metadata and simple integrations.
 image.thumbnail((960,960),Image.Resampling.LANCZOS);image.save(out/file.name,'WEBP',quality=80,method=6)

name=s['restaurant']['name'];initial=esc(name[:1].upper())
(out/'favicon.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="15" fill="{ink}"/><text x="32" y="47" text-anchor="middle" font-family="Georgia,serif" font-size="45" fill="{paper}">{initial}</text></svg>')
social=Image.new('RGB',(1200,630),paper)
draw=ImageDraw.Draw(social)
draw.rectangle((28,28,1172,602),outline=s['branding']['light']['line'],width=2)
display_name=' '.join(name.split())
social_font=fonts/('DejaVuSans.ttf' if s['branding']['typography']=='sans' else 'DejaVuSerif.ttf')
face=ImageFont.truetype(str(social_font),128)
left,top,right,bottom=draw.textbbox((0,0),display_name,font=face)
if right-left>990:
 face=ImageFont.truetype(str(social_font),max(1,int(128*990/(right-left))))
 left,top,right,bottom=draw.textbbox((0,0),display_name,font=face)
draw.text((600-(left+right)/2,287-(top+bottom)/2),display_name,font=face,fill=ink)
draw.line((545,420,655,420),fill=accent,width=4)
social.save(out/'social-preview.png',optimize=True)

qr_url=data['qrUrl']
widget=QrCodeWidget(qr_url,barLevel='M');widget.qr.make();matrix=widget.qr.modules;quiet=4;size=len(matrix)+quiet*2
qr=Image.new('RGB',(size*12,size*12),'white');qdraw=ImageDraw.Draw(qr);svg_paths=[]
for row,modules in enumerate(matrix):
 for col,dark in enumerate(modules):
  if dark:
   x,y=col+quiet,row+quiet;qdraw.rectangle((x*12,y*12,(x+1)*12-1,(y+1)*12-1),fill='black');svg_paths.append(f'M{x} {y}h1v1h-1z')
qr.save(out/'menu-qr.png',optimize=True)
(out/'menu-qr.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}" shape-rendering="crispEdges"><title>{esc(name)} - QR menu</title><desc>{esc(qr_url)}</desc><rect width="{size}" height="{size}" fill="white"/><path d="'+''.join(svg_paths)+'" fill="black"/></svg>')

for lang,p in data['prepared'].items():
 t=data['strings'][lang];currency=s['restaurant']['currency'];items=p['items'];allergens={a['id']:a for a in p['allergens']}
 money=lambda n:(f'{n:.2f}'.replace('.',',') if lang=='it' else f'{n:.2f}')+' '+('€' if currency=='EUR' else currency)
 styles={
  'title':ParagraphStyle('title',fontName='MenuSerif',fontSize=34,leading=41,textColor=colors.HexColor(ink),spaceAfter=8),
  'category':ParagraphStyle('category',fontName='MenuSerif',fontSize=24,leading=29,textColor=colors.HexColor(ink),spaceBefore=20,spaceAfter=12,keepWithNext=True),
  'item':ParagraphStyle('item',fontName='MenuSerif',fontSize=15,leading=19,textColor=colors.HexColor(ink)),
  'price':ParagraphStyle('price',fontName='MenuBold',fontSize=11,leading=17,textColor=colors.HexColor(ink),alignment=2),
  'body':ParagraphStyle('body',fontName='MenuSans',fontSize=9.5,leading=14,textColor=colors.HexColor(muted),spaceAfter=5),
  'small':ParagraphStyle('small',fontName='MenuSans',fontSize=8,leading=12,textColor=colors.HexColor(muted),spaceAfter=4),
  'food':ParagraphStyle('food',fontName='MenuSans',fontSize=10.5,leading=14,textColor=colors.HexColor(muted),spaceAfter=4),
  'declared':ParagraphStyle('declared',fontName='MenuBold',fontSize=10.5,leading=14,textColor=colors.HexColor(ink),spaceAfter=4),
  'notice':ParagraphStyle('notice',fontName='MenuSans',fontSize=9,leading=13,textColor=colors.HexColor(muted),backColor=colors.HexColor(paper),borderPadding=9,spaceBefore=10,spaceAfter=14),
 }
 P=lambda value,key='body':Paragraph(esc(value),styles[key])
 def allergy(entry):return ', '.join(allergens[a]['name'] for a in entry.get('allergens',[])) or t['noneDeclared']
 def header_footer(c,doc):
  c.saveState();c.setStrokeColor(colors.HexColor(s['branding']['light']['line']));c.line(18*mm,281*mm,192*mm,281*mm);c.setFont('MenuSans',8);c.setFillColor(colors.HexColor(muted));c.drawString(18*mm,286*mm,name);c.drawRightString(192*mm,286*mm,t['edition']);c.drawString(18*mm,12*mm,t['updated']+' '+s['updatedAt']);c.drawRightString(192*mm,12*mm,str(doc.page));c.restoreState()
 doc=SimpleDocTemplate(str(out/('menu-'+lang+'.pdf')),pagesize=A4,rightMargin=18*mm,leftMargin=18*mm,topMargin=24*mm,bottomMargin=22*mm,title=name+' - '+t['edition'],author=name,pageCompression=1,invariant=1)
 story=[P(name,'title'),P(loc(s['restaurant']['tagline'],lang)+' · '+loc(s['restaurant']['location'],lang)),P(t['cover']+' '+money(s['restaurant']['coverCharge'])+' · '+t['tax'],'small')]
 if s['isDemo']:story.append(P(t['demo'],'notice'))
 story.append(P(t['allergyIntro'],'food'))
 for category in p['categories']:
  entries=[i for i in items if i['category']==category['id']]
  if not entries:continue
  heading=P(category['name'],'category')
  for entry_index,item in enumerate(entries):
   unit=t.get(item.get('priceUnit'),'')
   price=money(item['price'])+' '+(t['bottle']+' · '+item['volume'] if item['kind']=='wine' else unit)
   if item['kind']=='wine' and item.get('glassPrice') is not None:
    glass_format=t['glass']
    if item.get('glassVolume'):glass_format+=' · '+item['glassVolume']
    price+=' / '+money(item['glassPrice'])+' '+glass_format
   table=Table([[P(item['name'],'item'),Paragraph(esc(price).replace(' / ','<br/>'),styles['price'])]],colWidths=[112*mm,62*mm]);table.setStyle(TableStyle([('VALIGN',(0,0),(-1,-1),'TOP'),('LEFTPADDING',(0,0),(-1,-1),0),('RIGHTPADDING',(0,0),(-1,-1),0),('BOTTOMPADDING',(0,0),(-1,-1),5)]));block=[table,P(item['description'])]
   tags=[t[b] for b in item.get('badges',[])]+([t[item['diet']]] if item.get('diet') else [])
   if item['availabilityState']!='available':tags.append(t[item['availabilityState']])
   if tags:block.append(P(' · '.join(tags),'small'))
   window=item.get('scheduleDisplay')
   if window:
    parts=[window['days'],window['times']]
    for field,key in [('from','scheduleFrom'),('until','scheduleUntil')]:
     if window[field]:parts.append(t[key]+' '+window[field])
    window_text=' · '.join(filter(None,parts))
    if window_text:block.append(P(t['schedule']+': '+window_text,'small'))
   if item['kind']=='wine':
    block.append(P(' · '.join(str(item[k]) for k in ['producer','grapes','vintage','alcohol'] if item.get(k)),'small'))
    if item.get('pairing'):block.append(P(t['pairing']+': '+item['pairing'],'small'))
   if item['kind']=='fixed':
    for course in item['courses']:
     label=course['label']+(' - '+t['chooseCount']+' '+str(course['choose']) if course['mode']=='choice' else '')
     dishes=[dish['name']+(' ('+t[dish['availabilityState']]+')' if dish['availabilityState']!='available' else '') for dish in course['items']]
     block.append(P(label+': '+', '.join(dishes),'body'))
    if item['inclusions']:
     block.append(P(t['includes'],'body'))
    for inclusion in item['inclusions']:
     block.append(P(inclusion['name']+' · '+inclusion['description']))
     if not inclusion.get('nonFood'):
      food_details=[]
      if inclusion['ingredients']:
       food_details.append(t['ingredients']+': '+', '.join(inclusion['ingredients']))
      food_details.append(t['allergens']+': '+allergy(inclusion))
      block.append(P(' · '.join(food_details),'food'))
    block.append(P(item['availability']+' · '+item['conditions'],'small'))
    if any(c['mode']=='choice' for c in item['courses']):block.append(P(t['choicesAllergens'],'small'))
    if item.get('reservationRequired'):block.append(P(t['reservationRequired'],'small'))
    if item.get('minPeople'):block.append(P(t['minPeople']+': '+str(item['minPeople']),'small'))
   if item['ingredients']:
    block.append(P(t['ingredients']+': '+', '.join(item['ingredients']),'food'))
   for kind in ['variants','supplements']:
    for opt in item.get(kind,[]):
     details=[t[kind]+': '+opt['label']+' '+('+' if kind=='supplements' else '')+money(opt['price'])]
     if opt['ingredients']:details.append(t['ingredients']+': '+', '.join(opt['ingredients']))
     details.append(t['allergens']+': '+allergy(opt))
     block.append(P(' · '.join(details),'food'))
   block.append(P(t['declared']+': '+allergy(item),'declared'));block.append(Spacer(1,9))
   story.append(KeepTogether(([heading] if entry_index==0 else [])+block))
 story.extend([PageBreak(),P(t['allergens'],'category'),P(t['traces'],'notice')])
 rows=[]
 legend_style=styles['food']
 for a in p['allergens']:
  rows.append([Paragraph('<b>'+str(a['id'])+' · '+esc(a['name'])+'</b><br/>'+esc(a['description']),legend_style)])
 legend=Table(rows,colWidths=[174*mm]);legend.setStyle(TableStyle([('BOTTOMPADDING',(0,0),(-1,-1),9),('TOPPADDING',(0,0),(-1,-1),5),('LINEBELOW',(0,0),(-1,-1),.3,colors.HexColor(s['branding']['light']['line']))]));story.append(legend)
 story.extend([Spacer(1,15),P(t['foodNote'],'food')]);doc.build(story,onFirstPage=header_footer,onLaterPages=header_footer)

from reportlab.pdfgen import canvas as pdfcanvas
c=pdfcanvas.Canvas(str(out/'supporto-qr.pdf'),pagesize=A5,invariant=1);width,height=A5
c.setFillColor(colors.HexColor(paper));c.rect(0,0,width,height,fill=1,stroke=0);c.setStrokeColor(colors.HexColor(s['branding']['light']['line']));c.rect(8*mm,8*mm,width-16*mm,height-16*mm,stroke=1,fill=0)
font_size=min(38,38*104*mm/max(pdfmetrics.stringWidth(name,'MenuSerif',38),1));c.setFont('MenuSerif',font_size);c.setFillColor(colors.HexColor(ink));c.drawCentredString(width/2,176*mm,name)
c.setFont('MenuSans',11);c.drawCentredString(width/2,158*mm,'Il nostro menù, sul tuo telefono.');c.setFont('MenuSans',9);c.setFillColor(colors.HexColor(muted));c.drawCentredString(width/2,148*mm,'Our menu, on your phone.')
c.drawImage(ImageReader(qr),24*mm,40*mm,width=100*mm,height=100*mm)
c.setFont('MenuSans',10);c.setFillColor(colors.HexColor(ink));c.drawCentredString(width/2,31*mm,'Scansiona il QR · Scan the QR')
menu_url=qr_url.split('?',1)[0]
address_style=ParagraphStyle('address',fontName='MenuSans',fontSize=10,leading=12,textColor=colors.HexColor(ink),alignment=TA_CENTER)
address=Paragraph(f'<link href="{esc(menu_url)}">{esc(menu_url.removeprefix("https://"))}</link>',address_style)
address_width=116*mm
address_box=KeepInFrame(address_width,(11 if s['isDemo'] else 16)*mm,[address])
_,address_height=address_box.wrapOn(c,address_width,16*mm)
address_box.drawOn(c,(width-address_width)/2,26*mm-address_height)
if s['isDemo']:
 c.setFont('MenuSans',7);c.setFillColor(colors.HexColor(muted));c.drawCentredString(width/2,12*mm,'ANTEPRIMA DEMO')
c.setTitle(name+' - QR menu');c.save()
print('Immagini responsive, QR SVG/PNG, menù PDF e supporto da tavolo generati.')
