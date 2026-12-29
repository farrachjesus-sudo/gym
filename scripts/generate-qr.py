import qrcode
from PIL import Image, ImageDraw, ImageFont
F='/usr/share/fonts/opentype/inter/'
f=lambda w,s: ImageFont.truetype(F+f'Inter-{w}.otf', s)
BLACK=(8,8,8); GOLD=(201,166,107); WHITE=(255,255,255); GRAY=(23,23,23); MUTED=(170,170,170)
BASE='https://github.com/farrachjesus-sudo/gym/raw/main/apk/'
icon=Image.open('store/icono-512.png').convert('RGBA')

def qr_img(url, size):
    q=qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_H, border=2, box_size=10)
    q.add_data(url); q.make(fit=True)
    im=q.make_image(fill_color=BLACK, back_color=WHITE).convert('RGBA').resize((size,size), Image.NEAREST)
    lg=icon.resize((size//5,size//5))
    pad=Image.new('RGBA',(lg.width+16,lg.height+16),WHITE)
    im.paste(pad,((size-pad.width)//2,(size-pad.height)//2)); im.paste(lg,((size-lg.width)//2,(size-lg.height)//2),lg)
    return im

def center(d, y, text, font, fill, W):
    w=d.textlength(text, font=font); d.text(((W-w)/2,y), text, font=font, fill=fill)

def card(path, W, H, url, over, title, sub, steps, qrs, k=1.0):
    g=lambda w,n: f(w,int(n*k))
    im=Image.new('RGB',(W,H),BLACK); d=ImageDraw.Draw(im)
    d.rectangle([24,24,W-24,H-24], outline=GOLD, width=3)
    ls=int(110*k); lg=icon.resize((ls,ls)); im.paste(lg,((W-ls)//2,int(60*k)),lg)
    y=int(195*k)
    center(d,y,'FARRACH PERFORMANCE',g('Black',46),WHITE,W); y+=int(62*k)
    center(d,y,'STRENGTH · CONTROL · PERFORMANCE',g('SemiBold',22),GOLD,W); y+=int(60*k)
    center(d,y,over,g('Bold',26),GOLD,W); y+=int(42*k)
    center(d,y,title,g('Black',52),WHITE,W); y+=int(72*k)
    center(d,y,sub,g('Regular',28),MUTED,W); y+=int(60*k)
    q=qr_img(url,qrs); fr=Image.new('RGB',(qrs+40,qrs+40),WHITE); im.paste(fr,((W-fr.width)//2,y)); im.paste(q,((W-qrs)//2,y+20),q); y+=qrs+int(80*k)
    for i,s in enumerate(steps):
        center(d,y,f'{i+1}. {s}',g('Regular',26),WHITE,W); y+=int(40*k)
    center(d,H-80,'TÉCNICA · FORTALEZA · SEGURIDAD',g('SemiBold',20),GOLD,W)
    im.save(path); print(path, im.size)

# Los clientes (Android y iPhone) usan la web; el único APK que se reparte es el del entrenador.
WEB='https://farrachperformance.expo.app/'
steps=['Escanea el código con la cámara del teléfono','iPhone: Compartir y «Agregar a inicio»','Android: menú de Chrome y «Agregar a pantalla principal»']
card('apk/qr/clientes-cartel.png',1240,1754,WEB,'APP PARA CLIENTES','COMIENZA TU ENTRENAMIENTO','Para Android y iPhone',steps,660,k=1.3)
card('apk/qr/clientes-compartir.png',1080,1350,WEB,'APP PARA CLIENTES','ENTRA A LA APP','Para Android y iPhone',steps,560)
card('apk/qr/admin-coach.png',1080,1350,BASE+'farrach-coach.apk','SOLO PARA EL ENTRENADOR','FARRACH COACH','Panel de administración',['Escanea con la cámara del teléfono','Instala la app y entra con tu cuenta'],560)
# QR sueltos
qr_img(WEB,800).save('apk/qr/qr-clientes.png')
qr_img(BASE+'farrach-coach.apk',800).save('apk/qr/qr-admin.png')
