#include "assets.h"
#include "imports.h"
typedef unsigned char B; typedef unsigned short W; typedef unsigned int D; typedef unsigned long long Q; typedef int I; typedef void *H;
#define NULL ((void*)0)
#define BAD ((H)(Q)-1)
#define CAP (2u*1024u*1024u)
#define BASE_VER 10504
#define BUILTIN_VER 10701
#define NET_CAP (CAP*4u/3u+64u)
#define CHECK_INTERVAL_MS 300000u
#define RETRY_FIRST_MS 15000u
#define RETRY_MAX_MS CHECK_INTERVAL_MS
#define TITLE L"Story Missions General"
#define ERR 0x10
#define INFO 0x40
#define ASK 0x24
#define FN(n,r,...) ((r (*)(__VA_ARGS__))(*(volatile Q*)(importdata+I_##n)))
__attribute__((section(".idata"),aligned(8))) volatile B importdata[4096]={1};
static W exe_path[1024],command[2200];
static W root[1024], installed[1024], previous[1024], marker[1024], netmarker[1024], app[1024], tmp[1024], side[1024], localpath[1024], urlpath[1024], chosen[1024], host[256], resource[2048], message[512];
static B current[CAP], candidate[CAP], response[NET_CAP], urlbytes[4096];
static const char default_url[]="https://raw.githubusercontent.com/apidethead1234-ops/story-missions-updates/main/general/StoryMissionsGeneral.kruupdate.b64";
static D current_len,current_ver, candidate_len;
static I corrected,offered,action_mode,online_configured,update_failed,transport_state;
/* State 0 idle, 1 checking, 2 retry, 3 verified, 4 offline override, 5 invalid, 6 stopped. */
static D retry_ms=RETRY_FIRST_MS;
static void copy(void*d,const void*s,D n){B*a=d;const B*b=s;while(n--)*a++=*b++;}
static void zero(void*d,D n){B*a=d;while(n--)*a++=0;}
static D wl(const W*s){D n=0;while(s[n])n++;return n;}
static I wcopy(W*d,D max,const W*s){D n=wl(s);if(n>=max)return 0;copy(d,s,(n+1)*2);return 1;}
static I join(W*d,D max,const W*a,const W*b){D n=wl(a),m=wl(b);if(n+m>=max)return 0;copy(d,a,n*2);copy(d+n,b,(m+1)*2);return 1;}
static I wequal(const W*a,const W*b){while(*a&&*b&&*a==*b){a++;b++;}return *a==*b;}
static I equal(const B*a,const B*b,D n){while(n--)if(*a++!=*b++)return 0;return 1;}
static D u32(const B*p){return (D)p[0]|(D)p[1]<<8|(D)p[2]<<16|(D)p[3]<<24;}
static I msg(const W*s,D flag){if(action_mode==5||action_mode==6)return 1;return FN(MessageBoxW,I,H,const W*,const W*,D)(NULL,s,TITLE,flag);}
static void die(const W*s){msg(s,ERR);FN(ExitProcess,void,D)(1);}
static I dir(W*p){return FN(CreateDirectoryW,I,const W*,H)(p,NULL)||FN(GetLastError,D,void)()==183;}
static D readfile(const W*p,B*b,D cap){H f=FN(CreateFileW,H,const W*,D,D,H,D,D,H)(p,0x80000000,1,NULL,3,0x80,NULL);if(f==BAD)return 0;D sz=FN(GetFileSize,D,H,D*)(f,NULL),n=0;I ok=sz&&sz<=cap&&FN(ReadFile,I,H,B*,D,D*,H)(f,b,sz,&n,NULL)&&n==sz;FN(CloseHandle,I,H)(f);return ok?n:0;}
static I write_atomic(const W*p,const B*b,D len){
 if(!join(tmp,1024,p,L".tmp"))return 0;
 H f=FN(CreateFileW,H,const W*,D,D,H,D,D,H)(tmp,0x40000000,0,NULL,2,0x80,NULL);if(f==BAD)return 0;
 D n=0;I ok=FN(WriteFile,I,H,const B*,D,D*,H)(f,b,len,&n,NULL)&&n==len&&FN(FlushFileBuffers,I,H)(f);
 FN(CloseHandle,I,H)(f);
 if(ok)ok=FN(MoveFileExW,I,const W*,const W*,D)(tmp,p,9);
 if(!ok)FN(DeleteFileW,I,const W*)(tmp);
 return ok;
}
static D verify(const B*b,D n){
 if(n<81||!equal(b,(const B*)"KASGEN1!",8))return 0;
 D v=u32(b+8),z=u32(b+12);
 if(v<BASE_VER||v>99999999||z>CAP-80||z+80!=n)return 0;
 H alg=NULL,ec=NULL,key=NULL;B hash[32];I valid=0;
 if(FN(BCryptOpenAlgorithmProvider,I,H*,const W*,const W*,D)(&alg,L"SHA256",NULL,0)<0)goto done;
 if(FN(BCryptHash,I,H,B*,D,const B*,D,B*,D)(alg,NULL,0,b,z+16,hash,32)<0)goto done;
 if(FN(BCryptOpenAlgorithmProvider,I,H*,const W*,const W*,D)(&ec,L"ECDSA_P256",NULL,0)<0)goto done;
 if(FN(BCryptImportKeyPair,I,H,H,const W*,H*,const B*,D,D)(ec,NULL,L"ECCPUBLICBLOB",&key,public_blob,sizeof public_blob,0)<0)goto done;
 valid=FN(BCryptVerifySignature,I,H,H,const B*,D,const B*,D,D)(key,NULL,hash,32,b+16+z,64,0)>=0;
 done:if(key)FN(BCryptDestroyKey,I,H)(key);if(ec)FN(BCryptCloseAlgorithmProvider,I,H,D)(ec,0);if(alg)FN(BCryptCloseAlgorithmProvider,I,H,D)(alg,0);
 return valid?v:0;
}
static I paths(void){
 D n=FN(GetEnvironmentVariableW,D,const W*,W*,D)(L"LOCALAPPDATA",root,1024);
 if(!n||n>=950)return 0;
 if(!join(side,1024,root,L"\\KruApidet")||!dir(side))return 0;
 if(!join(root,1024,side,L"\\StoryMissionsGeneral")||!dir(root))return 0;
 if(!join(installed,1024,root,L"\\current.kruupdate")||!join(app,1024,root,L"\\StoryMissionsGeneral.html")||!join(previous,1024,root,L"\\previous.kruupdate")||!join(marker,1024,root,L"\\StoryMissionsGeneral_UpdateStatus.js")||!join(netmarker,1024,root,L"\\StoryMissionsGeneral_NetworkStatus.js"))return 0;
 n=FN(GetModuleFileNameW,D,H,W*,D)(NULL,exe_path,1024);if(!n||n>=1024)return 0;wcopy(side,1024,exe_path);
 while(n&&side[n-1]!=L'\\')n--;side[n]=0;
 return join(localpath,1024,side,L"StoryMissionsGeneral.kruupdate")&&join(urlpath,1024,side,L"general-update-url.txt");
}
static void version(W*out,D v){
 D a=v/10000,b=v/100%100,c=v%100;W t[12];D n=0;
 do{t[n++]=(W)('0'+a%10);a/=10;}while(a);while(n)*out++=t[--n];*out++='.';
 if(b>=10)*out++='0'+b/10;*out++='0'+b%10;*out++='.';
 if(c>=10)*out++='0'+c/10;*out++='0'+c%10;*out=0;
}
static I write_marker(D v){
 B out[100],rev[12];D n=0,m=0;const char*pre="window.KruApidetStoryGeneralUpdateVersion=";
 while(*pre)out[n++]=(B)*pre++;
 do{rev[m++]=(B)('0'+v%10);v/=10;}while(v);while(m)out[n++]=rev[--m];out[n++]=';';out[n++]='\n';
 return write_atomic(marker,out,n);
}
static void write_network(I st,D retry){
 B out[150],rev[12];D n=0,m=0;const char*pre="window.KruApidetStoryGeneralNetwork={state:";
 while(*pre)out[n++]=(B)*pre++;out[n++]=(B)('0'+st);
 const char*sep=",retrySeconds:";while(*sep)out[n++]=(B)*sep++;
 D v=retry/1000;do{rev[m++]=(B)('0'+v%10);v/=10;}while(v);while(m)out[n++]=rev[--m];
 const char*end="};\n";while(*end)out[n++]=(B)*end++;
 write_atomic(netmarker,out,n);
}
static I ensure_current(void){
 D len=u32(current+12),n=readfile(app,candidate,CAP);
 if((n!=len||!equal(candidate,current+16,len))&&!write_atomic(app,current+16,len))return 0;
 /* Announce only the installed page, never an uncommitted candidate. */
 if(!write_marker(current_ver)){if(action_mode!=4)msg(L"Update status file could not be written. Reopen the EXE to refresh.",INFO);}
 return 1;
}
static void load_current(void){
 current_len=readfile(installed,current,CAP);
 current_ver=verify(current,current_len);
 if(current_ver<BUILTIN_VER){
  if(current_len&&!current_ver&&action_mode!=4)msg(L"Installed update could not be verified. Starting the built-in release. Export your backup before further changes.",ERR);
  copy(current,baseline,sizeof baseline);current_len=sizeof baseline;current_ver=verify(current,current_len);
  if(current_ver!=BUILTIN_VER)die(L"Built-in application signature failed. Please obtain a fresh copy.");
 }
}
static I offer(I manual){
 D v=verify(candidate,candidate_len);
 if(!v){if(manual)msg(L"Update rejected: invalid package or signature.",ERR);return 0;}
 if(v<=current_ver){if(manual)msg(L"This version is already installed or older. No changes made.",INFO);return 0;}
 offered=1;
 /* Back up the verified current package. Browser student data is never written by native code. */
 if(!write_atomic(previous,current,current_len)||!write_atomic(installed,candidate,candidate_len)){
  update_failed=1;if(action_mode!=4)msg(L"Could not save update. The previous version is retained.",ERR);return 0;
 }
 /* The new HTML is the active app. If replacement fails, restore previous signed package. */
 if(!write_atomic(app,candidate+16,u32(candidate+12))){
  I rolled=write_atomic(installed,current,current_len);update_failed=1;
  if(action_mode!=4)msg(rolled?L"Could not replace the app page. The previous version is retained.":L"App page was not replaced. A pending signed release will be retried next time.",ERR);
  return 0;
 }
 copy(current,candidate,candidate_len);current_len=candidate_len;current_ver=v;corrected=1;
 /* No confirmation/cancel: signed higher version is mandatory. */
 if(!write_marker(v)&&action_mode!=4)msg(L"App updated. Reopen the EXE if the current browser tab does not refresh.",INFO);
 return 1;
}
typedef struct {D size;H owner,instance;const W*filter;W*custom;D maxcustom,index;W*file;D maxfile;W*filetitle;D maxfiletitle;const W*initial,*title;D flags;W offset,extension;const W*defext;Q data;H hook;const W*templ;H reserved;D reserved2,flagsEx;} OFN;
static I choose(void){
 static const W filter[]=L"Story Missions update (*.kruupdate)\0*.kruupdate\0All files\0*.*\0\0";
 OFN f;zero(&f,sizeof f);f.size=sizeof f;f.filter=filter;f.index=1;f.file=chosen;f.maxfile=1024;f.title=L"Select a signed Story Missions update";f.defext=L"kruupdate";f.flags=0x1000|0x800|0x8|0x80000;
 return FN(GetOpenFileNameW,I,OFN*)(&f);
}
static I ascii_url(D n){
 const B*pre=(const B*)"https://";
 if(n<10||!equal(urlbytes,pre,8))return 0;
 while(n&&(urlbytes[n-1]=='\r'||urlbytes[n-1]=='\n'||urlbytes[n-1]==' '))n--;
 D i=8,k=0;for(;i<n&&urlbytes[i]!='/';i++){B c=urlbytes[i];if(k>=255||!((c>='a'&&c<='z')||(c>='A'&&c<='Z')||(c>='0'&&c<='9')||c=='.'||c=='-'))return 0;host[k++]=c;}host[k]=0;
 if(!k||i==n||n-i>=2048)return 0;
 for(k=0;i<n;i++){B c=urlbytes[i];if(c<33||c>126||c=='#'||c=='\\')return 0;resource[k++]=c;}resource[k]=0;return 1;
}
/* Transport is either original signed binary or strict marked Base64. Signature verification always happens after decoding. */
static I b64val(B c){
 if(c>='A'&&c<='Z')return c-'A';if(c>='a'&&c<='z')return c-'a'+26;if(c>='0'&&c<='9')return c-'0'+52;if(c=='+')return 62;if(c=='/')return 63;return -1;
}
static D unpack(D n){
 if(n<8)return 0;
 if(equal(response,(const B*)"KASGEN1!",8)){if(n>CAP)return 0;copy(candidate,response,n);return n;}
 if(!equal(response,(const B*)"KASM64V1",8)||n<10)return 0;
 D i=8,o=0;while(i<n&&(response[i]=='\r'||response[i]=='\n'))i++;
 I group[4],g=0,ended=0;
 for(;i<n;i++){
  B c=response[i];if(c=='\r'||c=='\n')continue;
  if(ended)return 0;
  I v=c=='='?-2:b64val(c);if(v==-1)return 0;
  group[g++]=v;if(g!=4)continue;g=0;
  if(group[0]<0||group[1]<0||o>=CAP)return 0;
  if(group[2]==-2){if(group[3]!=-2||(group[1]&15))return 0;candidate[o++]=(B)((group[0]<<2)|(group[1]>>4));ended=1;continue;}
  if(group[2]<0||o+2>CAP)return 0;
  candidate[o++]=(B)((group[0]<<2)|(group[1]>>4));candidate[o++]=(B)((group[1]<<4)|(group[2]>>2));
  if(group[3]==-2){if(group[2]&3)return 0;ended=1;continue;}
  if(group[3]<0||o>=CAP)return 0;candidate[o++]=(B)((group[2]<<6)|group[3]);
 }
 return g==0?o:0;
}
static D online(void){
 transport_state=2;
 D n=readfile(urlpath,urlbytes,sizeof urlbytes);
 if(!n){n=sizeof default_url-1;copy(urlbytes,default_url,n);}
 /* A deliberate local "offline" override is useful for isolated operation/tests. */
 if(n>=7&&equal(urlbytes,(const B*)"offline",7)&&(n==7||urlbytes[7]=='\r'||urlbytes[7]=='\n')){transport_state=4;return 0;}
 online_configured=1;
 if(!ascii_url(n)){if(action_mode==1)msg(L"Invalid general-update-url.txt. Use https://hostname/path/StoryMissionsGeneral.kruupdate",ERR);return 0;}
 H sess=NULL,conn=NULL,req=NULL;D got=0,total=0,code=0,sz=4,policy=0,declared=0;I ok=0,has_len=0;
 sess=FN(WinHttpOpen,H,const W*,D,const W*,const W*,D)(L"KruApidetStoryGeneral/1.5",0,NULL,NULL,0);if(!sess)goto done;
 FN(WinHttpSetTimeouts,I,H,I,I,I,I)(sess,1500,2500,3000,4000);
 conn=FN(WinHttpConnect,H,H,const W*,W,D)(sess,host,443,0);if(!conn)goto done;
 req=FN(WinHttpOpenRequest,H,H,const W*,const W*,const W*,const W*,const W**,D)(conn,L"GET",resource,NULL,NULL,NULL,0x00800000);if(!req)goto done;
 if(!FN(WinHttpSetOption,I,H,D,H,D)(req,88,&policy,4))goto done;
 if(!FN(WinHttpSendRequest,I,H,const W*,D,H,D,D,Q)(req,NULL,0,NULL,0,0,0)||!FN(WinHttpReceiveResponse,I,H,H)(req,NULL))goto done;
 if(!FN(WinHttpQueryHeaders,I,H,D,const W*,H,D*,D*)(req,19|0x20000000,NULL,&code,&sz,NULL)||code!=200)goto done;
 sz=4;has_len=FN(WinHttpQueryHeaders,I,H,D,const W*,H,D*,D*)(req,5|0x20000000,NULL,&declared,&sz,NULL);
 if(has_len&&(!declared||declared>=NET_CAP))goto done;
 Q started=FN(GetTickCount64,Q,void)();
 while(total<NET_CAP){if(FN(GetTickCount64,Q,void)()-started>20000)goto done;D chunk=NET_CAP-total;if(chunk>65536)chunk=65536;if(!FN(WinHttpReadData,I,H,H,D,D*)(req,response+total,chunk,&got))goto done;if(!got){ok=!has_len||total==declared;break;}total+=got;if(has_len&&total>declared)goto done;}
 done:if(req)FN(WinHttpCloseHandle,I,H)(req);if(conn)FN(WinHttpCloseHandle,I,H)(conn);if(sess)FN(WinHttpCloseHandle,I,H)(sess);
 if(!ok)return 0;
 D decoded=unpack(total);
 if(!decoded||!verify(candidate,decoded)){transport_state=5;return 0;}
 transport_state=3;return decoded;
}
/* Register one per-user URL handler so a click in the app opens this same EXE.
   No admin privileges, shell command execution, or input-controlled executable path. */
static I regval(const W*path,const W*name,const W*value){
 H k=NULL;D disp=0;
 I r=FN(RegCreateKeyExW,I,H,const W*,D,W*,D,D,H,H*,D*)((H)(Q)0xffffffff80000001ULL,path,0,NULL,0,2,NULL,&k,&disp);
 if(r)return 0;
 r=FN(RegSetValueExW,I,H,const W*,D,D,const B*,D)(k,name,0,1,(const B*)value,(wl(value)+1)*2);
 FN(RegCloseKey,I,H)(k);return r==0;
}
static I register_protocol(void){
 /* Windows paths cannot contain double quotes; retain the exact module path. */
 if(!join(command,2200,L"\"",exe_path))return 0;
 D n=wl(command);if(n+8>=2200)return 0;
 wcopy(command+n,2200-n,L"\" \"%1\"");
 const W*base=L"Software\\Classes\\kruapidet-story-general";
 return regval(base,NULL,L"URL:Story Missions General") &&
        regval(base,L"URL Protocol",L"") &&
        regval(L"Software\\Classes\\kruapidet-story-general\\shell\\open\\command",NULL,command);
}
static I get_action(void){
 D n=0;W**argv=FN(CommandLineToArgvW,W**,const W*,I*)(FN(GetCommandLineW,const W*,void)(),(I*)&n);
 if(!argv)return -1;I a=-1;
 if(n==1)a=0;
 else if(n==2){
  if(wequal(argv[1],L"kruapidet-story-general://check")||wequal(argv[1],L"kruapidet-story-general://check/")||wequal(argv[1],L"--check-update"))a=1;
  if(wequal(argv[1],L"kruapidet-story-general://file")||wequal(argv[1],L"kruapidet-story-general://file/")||wequal(argv[1],L"--install-update"))a=2;
  if(wequal(argv[1],L"--check-update-once"))a=5;
  if(wequal(argv[1],L"--watch-update-only"))a=6;
  if(wequal(argv[1],L"kruapidet-story-general://stop")||wequal(argv[1],L"kruapidet-story-general://stop/")||wequal(argv[1],L"--stop-update-checks"))a=3;
 }
 FN(LocalFree,H,H)(argv);return a;
}

static H acquire(const W*name){
 H lock=FN(CreateMutexW,H,H,I,const W*)(NULL,1,name);D err=FN(GetLastError,D,void)();
 if(!lock)return NULL;
 if(err==183){FN(CloseHandle,I,H)(lock);return NULL;}
 return lock;
}
static void unlock(H lock){if(lock){FN(ReleaseMutex,I,H)(lock);FN(CloseHandle,I,H)(lock);}}
static D check_sources(void){
 candidate_len=readfile(localpath,candidate,CAP);if(candidate_len)offer(0);
 write_network(1,0);
 candidate_len=online();
 if(candidate_len)offer(0);
 if(update_failed)transport_state=2;
 if(transport_state==3){retry_ms=RETRY_FIRST_MS;write_network(3,0);return CHECK_INTERVAL_MS;}
 D delay=retry_ms;
 if(retry_ms<RETRY_MAX_MS){retry_ms*=2;if(retry_ms>RETRY_MAX_MS)retry_ms=RETRY_MAX_MS;}
 write_network(transport_state,delay);
 return delay;
}
static const W lock_name[]=L"Local\\KruApidetStoryGeneralUpdateV1";
static const W watch_name[]=L"Local\\KruApidetStoryGeneralWatcherV14";
static const W stop_name[]=L"Local\\KruApidetStoryGeneralStopV14";
static void watch(void){
 H worker=acquire(watch_name);if(!worker)return; /* One checker per edition per Windows session. */
 H stop=FN(CreateEventW,H,H,I,I,const W*)(NULL,1,0,stop_name);
 if(!stop){unlock(worker);return;}
 action_mode=4;
 D delay=0;
 for(;;){
  D w=FN(WaitForSingleObject,D,H,D)(stop,delay);
  if(w!=258)break;
  H lock=acquire(lock_name);
  if(!lock){delay=1000;continue;}
  corrected=offered=online_configured=update_failed=0;
  load_current();
  delay=ensure_current()?check_sources():RETRY_FIRST_MS;
  unlock(lock);
 }
 H lock=acquire(lock_name);if(lock){write_network(6,0);unlock(lock);}
 FN(CloseHandle,I,H)(stop);unlock(worker);
}
void entry(void){
 action_mode=get_action();
 if(action_mode<0){msg(L"Unsupported Story Missions action. No change made.",ERR);FN(ExitProcess,void,D)(1);}
 if(action_mode==3){
  H stop=FN(CreateEventW,H,H,I,I,const W*)(NULL,1,0,stop_name);
  if(stop){FN(SetEvent,I,H)(stop);FN(CloseHandle,I,H)(stop);msg(L"Automatic checks stopped. Open the main EXE to start them again.",INFO);}
  FN(ExitProcess,void,D)(0);
 }
 H lock=acquire(lock_name);
 if(!lock){msg(L"Story Missions is starting or updating. Please try again shortly.",INFO);FN(ExitProcess,void,D)(0);}
 if(!paths())die(L"Cannot prepare the application folder in LocalAppData.");
 if(action_mode==0&&!register_protocol())msg(L"Unable to register the in-app update link. Automatic update checks still run when the EXE is open.",INFO);
 load_current();
 if(!ensure_current())die(L"Cannot prepare the verified app page. Close the browser and try again.");
 if(action_mode==2){
  if(choose()){candidate_len=readfile(chosen,candidate,CAP);offer(1);}
  else msg(L"No update selected. Current application is unchanged.",INFO);
 } else if(action_mode!=0&&action_mode!=6)check_sources();
 if(action_mode==6){unlock(lock);watch();}
 else if(action_mode!=0){
  if(corrected)msg(L"Verified update installed automatically. The open Story Missions tab will back up its work and reload.",INFO);
  else if(action_mode==1&&!offered)msg(transport_state==3?L"No newer verified release was found.":L"Update center unavailable or package incomplete. The current app still works. The background checker will retry if running.",INFO);
  unlock(lock);
 } else {
  H v=FN(ShellExecuteW,H,H,const W*,const W*,const W*,const W*,I)(NULL,L"open",app,NULL,root,1);
  if((Q)v<=32)die(L"Unable to open the default browser. Make sure Microsoft Edge or Chrome is installed.");
  unlock(lock);
  watch();
 }
 FN(ExitProcess,void,D)(action_mode==5&&update_failed?2:0);
}
