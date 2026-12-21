from pathlib import Path
import struct,base64,hashlib,subprocess,shutil
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature
p=Path(__file__).resolve().parent
src=p/'src';(p/'out').mkdir(exist_ok=True)
html=(p/'app.html').read_text()
# This is exclusively the publicly authorized General Edition, with a disposable signing key.
assert 'Windows ครูทั่วไป' in html and 'script.google.com' not in html
key=ec.generate_private_key(ec.SECP256R1());pub=key.public_key().public_numbers()
def sig(s,v):
 b=s.encode();msg=b'KASGEN1!'+struct.pack('<II',v,len(b))+b;r,t=decode_dss_signature(key.sign(msg,ec.ECDSA(hashes.SHA256())));return msg+r.to_bytes(32,'big')+t.to_bytes(32,'big')
base=sig(html,10701);candidate=sig(html.replace('1.7.1','1.7.2').replace('10701','10702'),10702)
blob=struct.pack('<II',0x31534345,32)+pub.x.to_bytes(32,'big')+pub.y.to_bytes(32,'big')
(src/'assets.h').write_text('static const unsigned char public_blob[]={'+','.join(map(str,blob))+'};\nstatic const unsigned char baseline[]={'+','.join(map(str,base))+'};\n')
subprocess.run(['python3',str(src/'build_pe.py')],check=True)
shutil.copy(p/'out/StoryMissions_General_v1.7.1.exe',p/'general.exe')
(p/'general-candidate.b64').write_text('KASM64V1\n'+base64.b64encode(candidate).decode()+'\n')
(p/'baseline.sha256').write_text(hashlib.sha256(base).hexdigest())
print('Built public General disposable fixtures')
