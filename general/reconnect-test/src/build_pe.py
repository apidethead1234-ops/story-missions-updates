from pathlib import Path
import struct as s, subprocess, sys
P=Path(__file__).resolve().parent
# IAT slots are explicit and identical in the C declarations and in the PE loader directory.
DLLS={
'kernel32.dll':['GetEnvironmentVariableW','CreateDirectoryW','CreateFileW','GetFileSize','ReadFile','WriteFile','FlushFileBuffers','CloseHandle','MoveFileExW','DeleteFileW','GetModuleFileNameW','ExitProcess','CreateMutexW','GetLastError','GetCommandLineW','LocalFree','ReleaseMutex','CreateEventW','SetEvent','WaitForSingleObject','GetTickCount64'],
'user32.dll':['MessageBoxW'],
'shell32.dll':['ShellExecuteW','CommandLineToArgvW'],
'advapi32.dll':['RegCreateKeyExW','RegSetValueExW','RegCloseKey'],
'comdlg32.dll':['GetOpenFileNameW'],
'bcrypt.dll':['BCryptOpenAlgorithmProvider','BCryptHash','BCryptImportKeyPair','BCryptVerifySignature','BCryptDestroyKey','BCryptCloseAlgorithmProvider'],
'winhttp.dll':['WinHttpOpen','WinHttpConnect','WinHttpOpenRequest','WinHttpSetTimeouts','WinHttpSetOption','WinHttpSendRequest','WinHttpReceiveResponse','WinHttpQueryHeaders','WinHttpReadData','WinHttpCloseHandle']
}
offset=0; lines=[]; slots={}
for dll,names in DLLS.items():
    slots[dll]=offset
    for name in names:
        lines.append(f'#define I_{name} {offset}')
        offset+=8
    offset+=8
(P/'imports.h').write_text('\n'.join(lines)+'\n')
BASE=0x140000000
def a(n,k):return (n+k-1)//k*k
def cmd(*args):subprocess.run(args,cwd=P,check=True)
def build(name,updater):
    cmd('gcc','-c','launcher.c','-o','app.o','-mabi=ms','-ffreestanding','-fshort-wchar','-mno-red-zone','-fpie','-fno-stack-protector','-fno-asynchronous-unwind-tables','-fno-unwind-tables','-O2','-fno-builtin',f'-DUPDATER={updater}')
    cmd('ld','-T','layout.ld','-o','app.elf','app.o')
    elf=(P/'app.elf').read_bytes()
    entry=s.unpack_from('<Q',elf,24)[0]
    shoff=s.unpack_from('<Q',elf,40)[0]; shent,shnum,shstr=s.unpack_from('<HHH',elf,58)
    sh=[s.unpack_from('<IIQQQQIIQQ',elf,shoff+i*shent) for i in range(shnum)]
    names=elf[sh[shstr][4]:sh[shstr][4]+sh[shstr][5]]
    secs=[]
    for x in sh:
        n=names[x[0]:].split(b'\0',1)[0].decode(); typ,flags,va,off,size=x[1:6]
        if not flags&2 or not size: continue
        if n not in ('.text','.rdata','.data','.bss','.idata'):raise RuntimeError(n)
        flags2={'.text':0x60000020,'.rdata':0x40000040,'.data':0xc0000040,'.bss':0xc0000080,'.idata':0xc0000040}[n]
        secs.append([n,va-BASE,size,bytearray(elf[off:off+size]) if typ!=8 else bytearray(),flags2])
    imp=next(x for x in secs if x[0]=='.idata'); rva=imp[1]; dat=imp[3]
    assert len(dat)==4096
    cursor=512; desc=cursor; cursor+=20*(len(DLLS)+1)
    for i,(dll,fns) in enumerate(DLLS.items()):
        dllpos=cursor; b=dll.encode()+b'\0'; dat[cursor:cursor+len(b)]=b;cursor+=len(b);cursor=a(cursor,8)
        oft=cursor;cursor+=8*(len(fns)+1)
        for j,fn in enumerate(fns):
            hint=cursor; b=b'\0\0'+fn.encode()+b'\0';dat[cursor:cursor+len(b)]=b;cursor=a(cursor+len(b),2)
            s.pack_into('<Q',dat,oft+j*8,rva+hint)
            s.pack_into('<Q',dat,slots[dll]+j*8,rva+hint)
        s.pack_into('<IIIII',dat,desc+i*20,rva+oft,0,0,rva+dllpos,rva+slots[dll])
    assert cursor<4096
    # All C code/data references are RIP-relative. An ABSOLUTE-only relocation block allows relocation
    # without changing any bytes, because no image VA is stored in the binary.
    relocva=a(max(x[1]+x[2] for x in secs),4096)
    secs.append(['.reloc',relocva,12,bytearray(s.pack('<IIHH',0x1000,12,0,0)),0x42000040])
    secs.sort(key=lambda x:x[1])
    hdrsz=a(0x80+4+20+240+40*len(secs),512)
    pe=bytearray(hdrsz);pe[0:2]=b'MZ';s.pack_into('<I',pe,0x3c,0x80)
    pe[0x80:0x84]=b'PE\0\0'
    s.pack_into('<HHIIIHH',pe,0x84,0x8664,len(secs),0,0,0,240,0x22)
    o=0x98
    s.pack_into('<HBBIIIIIQ',pe,o,0x20b,14,0,sum(a(len(x[3]),512) for x in secs if x[0]=='.text'),sum(a(len(x[3]),512) for x in secs if x[0]!='.text'),sum(x[2] for x in secs if x[0]=='.bss'),entry-BASE,0x1000,BASE)
    s.pack_into('<IIHHHHHHIIIIHHQQQQII',pe,o+32,4096,512,6,0,0,0,6,0,0,a(relocva+12,4096),hdrsz,0,2,0x8160,0x100000,0x10000,0x100000,0x10000,0,16)
    # optional header data directories
    s.pack_into('<II',pe,o+112+8,rva+desc,20*(len(DLLS)+1))
    s.pack_into('<II',pe,o+112+5*8,relocva,12)
    s.pack_into('<II',pe,o+112+12*8,rva,offset)
    raw=hdrsz
    for i,(n,va,sz,d,flags) in enumerate(secs):
        z=a(len(d),512)
        s.pack_into('<8sIIIIIIHHI',pe,o+240+i*40,n.encode(),sz,va,z,raw if z else 0,0,0,0,0,flags)
        if z:pe.extend(d+b'\0'*(z-len(d)));raw+=z
    out=P.parent/'out'/name;out.write_bytes(pe)
    print(out, len(pe))
build('StoryMissions_General_v1.7.1.exe',0)
