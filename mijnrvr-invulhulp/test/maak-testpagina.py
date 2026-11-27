"""Bouwt een schone testpagina uit een zelf opgeslagen, LEEG aanvraagformulier van MijnRvR.

Gebruik:  python3 -I maak-testpagina.py "opgeslagen pagina.html" fixture.html

Neemt alleen de structuur over (ids, namen, types, keuzeteksten, tabindeling, lege plekhouders).
Alle scripts en handlers uit het origineel worden weggelaten en vervangen door eigen stub-aanroepen.
De inhoud van tekstvelden wordt nooit overgenomen en de lijst met advocaten wordt vervangen door
verzonnen namen. Zet de opgeslagen pagina zelf nooit in de repository."""
import sys, re, html, json
from html.parser import HTMLParser
src=open(sys.argv[1],encoding='utf-8',errors='replace').read()
PANELS=['korting','pnlClassificatieTegenpartij','zaakFinancieelBelangJa','zaakCassatieTrue','zaakRechtsbelangToevoegingTrue','tegenstrijdigBelang']
class P(HTMLParser):
    def __init__(s):
        super().__init__(convert_charrefs=True); s.out=[]; s.tab=None; s.sel=None; s.opt=None; s.lab=None; s.ta=False; s.com=0
    def ev(s,a):
        for e in('onchange','onclick','onblur'):
            if e in a and 'A4J.AJAX.Submit' in a[e]: yield e
    def handle_starttag(s,t,a):
        a=dict(a); i=a.get('id','')
        if t=='div' and re.fullmatch(r'tab\d',i): s.tab=i; s.out.append(('tab',i))
        if t=='span' and i.startswith('tabbeddata:') and i[11:] in PANELS: s.out.append(('panel',i))
        if t=='span' and i.endswith('Error') and not i.startswith('tabbeddata'): s.out.append(('err',i))
        if t=='input' and a.get('type') in('text','radio','submit','button'):
            s.out.append(('input',{'id':i,'name':a.get('name'),'type':a['type'],'value':a.get('value'),'dis':'disabled' in a,'ev':list(s.ev(a))}))
        if t=='textarea': s.out.append(('textarea',{'id':i,'name':a.get('name'),'ev':list(s.ev(a))}))
        if t=='select':
            s.sel={'id':i,'name':a.get('name'),'dis':'disabled' in a,'ev':list(s.ev(a)),'opts':[]}; s.out.append(('select',s.sel))
        if t=='option' and s.sel is not None:
            s.opt=[a.get('value',''),'', 'selected' in a]; s.sel['opts'].append(s.opt)
        if t=='label' and a.get('for'): s.lab=[a['for'],'']; s.out.append(('label',s.lab))
    def handle_endtag(s,t):
        if t=='select': s.sel=None
        if t=='option': s.opt=None
        if t=='label': s.lab=None
    def handle_data(s,d):
        if s.opt is not None: s.opt[1]+=d
        if s.lab is not None: s.lab[1]+=d
p=P(); p.feed(re.sub(r'(?is)<script\b.*?</script>','',src))
e=lambda x: html.escape(x or '',quote=True)
H=['<!doctype html><html><head><meta charset="utf-8"><title>Testpagina</title></head><body><form id="tabbeddata" name="tabbeddata" action="about:blank" method="post">']
open_tab=False; n=0
def h(evs): return ''.join(' %s="A4J.AJAX.Submit(\'tabbeddata\',event,{control:this})"'%x for x in evs)
for kind,d in p.out:
    if kind=='tab':
        if open_tab: H.append('</div>')
        H.append('<div id="%s"%s>'%(d,'' if d=='tab4' else ' style="display:none"')); open_tab=True
    elif kind=='panel': H.append('<span id="%s"></span>'%e(d))
    elif kind=='err': H.append('<span class="errorClass" id="%s"></span>'%e(d))
    elif kind=='label': H.append('<label for="%s">%s</label>'%(e(d[0]),e(d[1])))
    elif kind=='input':
        n+=1
        # Alleen vaste waarden van keuzerondjes en knoppen overnemen; nooit de inhoud van tekstvelden.
        v=d['value'] if d['type'] in ('radio','submit','button') else None
        H.append('<input id="%s" name="%s" type="%s"%s%s%s>'%(e(d['id']),e(d['name']),d['type'],'' if v is None else ' value="%s"'%e(v),' disabled' if d['dis'] else '',h(d['ev'])))
    elif kind=='textarea': n+=1; H.append('<textarea id="%s" name="%s"%s></textarea>'%(e(d['id']),e(d['name']),h(d['ev'])))
    elif kind=='select':
        n+=1; opts=d['opts']
        if d['id']=='tabbeddata:rechtsbijstandverlener': opts=[['A00001','Testadvocaat, T. (A00001)',True],['A00002','Voorbeeld, V. (A00002)',False]]
        if d['id']=='tabbeddata:postLand': opts=opts[:3]
        H.append('<select id="%s" name="%s"%s%s>%s</select>'%(e(d['id']),e(d['name']),' disabled' if d['dis'] else '',h(d['ev']),''.join('<option value="%s"%s>%s</option>'%(e(o[0]),' selected' if o[2] else '',e(o[1].strip())) for o in opts)))
if open_tab: H.append('</div>')
H.append('</form></body></html>')
open(sys.argv[2],'w',encoding='utf-8').write('\n'.join(H))
print('controls',n,'bytes',sum(map(len,H)))
