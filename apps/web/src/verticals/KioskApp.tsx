import {useCallback,useEffect,useMemo,useState, type FormEvent} from 'react';
import './verticals.css';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { useI18n } from '../i18n/react';

type Lang = 'en'|'vi'|'zh';
type Product = {id:string;name:string;sku:string;category:string;price:number;emoji:string};
type Menu = {deviceId:string;branchId:string;branchName:string;deviceName:string;currency:string;paymentMode:string;products:Product[]};
type CartLine = {id:string;product:Product;quantity:number};
type Branch = {id:string;name:string;code:string};
const copy={
  en:{welcome:'Welcome',start:'Start ordering',dine:'Dine in',takeaway:'Takeaway',menu:'Menu',search:'Search menu...',cart:'Your order',checkout:'Checkout',confirm:'Place order · Pay at counter',back:'Back',name:'Name (optional)',note:'Special instructions (optional)',total:'Total (GST included)',counter:'Pay at cashier',again:'New order',paired:'Paired kiosk',setup:'Staff device pairing',login:'Log in as manager',pair:'Pair kiosk',empty:'No items yet',need:'Your order is recorded, but NOT paid. Please pay at the cashier.',tax:'GST included'},
  vi:{welcome:'Chào mừng',start:'Bắt đầu đặt món',dine:'Dùng tại quán',takeaway:'Mang đi',menu:'Thực đơn',search:'Tìm món...',cart:'Giỏ hàng',checkout:'Xác nhận đơn',confirm:'Đặt món · Trả tại quầy',back:'Quay lại',name:'Tên khách (không bắt buộc)',note:'Ghi chú (không bắt buộc)',total:'Tổng (đã gồm GST)',counter:'Thanh toán tại thu ngân',again:'Đơn mới',paired:'Kiosk đã kết nối',setup:'Nhân viên ghép thiết bị',login:'Đăng nhập quản lý',pair:'Đăng ký Kiosk',empty:'Chưa có món',need:'Đơn đã được ghi nhận nhưng CHƯA THANH TOÁN. Vui lòng trả tiền ở quầy.',tax:'Đã gồm GST'},
  zh:{welcome:'欢迎',start:'开始点餐',dine:'堂食',takeaway:'外带',menu:'菜单',search:'搜索菜品...',cart:'购物车',checkout:'确认订单',confirm:'下单 · 柜台付款',back:'返回',name:'姓名（选填）',note:'备注（选填）',total:'总计（含 GST）',counter:'到收银台付款',again:'新订单',paired:'设备已配对',setup:'员工配对设备',login:'管理员登录',pair:'配对自助点餐机',empty:'购物车为空',need:'订单已记录，但尚未付款。请到收银台付款。',tax:'含 GST'}
} as const;
const tokenKey='posau-pilot-kiosk-token';
const imageKey='posau-pilot-kiosk-image';
const bgKey='posau-pilot-kiosk-bg';

async function call<T>(url:string,token:string,method='GET',payload?:unknown):Promise<T>{
 const response=await fetch(url,{method,credentials:'same-origin',cache:'no-store',headers:{'Accept':'application/json',
  ...(method!=='GET'?{'X-POS-Request':'1','Content-Type':'application/json'}:{}),
  ...(token?{'X-Kiosk-Token':token}:{})},body:payload===undefined?undefined:JSON.stringify(payload)});
 const data=await response.json().catch(()=>null);
 if(!response.ok)throw new Error(data?.error?.message||data?.error?.messageKey||`HTTP ${response.status}`);
 return data as T;
}

export default function KioskApp(){
 const { locale, t: translate, money: formatMoney } = useI18n();
 const lang: Lang = locale === 'vi' ? 'vi' : locale === 'zh-CN' ? 'zh' : 'en';
 const t = useMemo(() => Object.fromEntries(
   Object.keys(copy.en).map((key) => {
     const phrase = copy.en[key as keyof typeof copy.en];
     const result = lang === 'vi' ? copy.vi[key as keyof typeof copy.vi]
       : lang === 'zh' ? copy.zh[key as keyof typeof copy.zh] : translate(phrase);
     return [key, result];
   })
 ) as { [K in keyof typeof copy.en]: string }, [lang, translate]);
 const money = (cents: number) => formatMoney(cents, 'AUD');
 const [token,setToken]=useState(()=>localStorage.getItem(tokenKey)||'');
 const [menu,setMenu]=useState<Menu|null>(null);
 const [view,setView]=useState<'setup'|'welcome'|'catalog'|'checkout'|'success'>(token?'welcome':'setup');
 const [service,setService]=useState<'dine_in'|'takeaway'>('takeaway');
 const [pickupMode,setPickupMode]=useState<'asap'|'later'>('asap');
 const [pickupAt,setPickupAt]=useState('');
 const [category,setCategory]=useState('All');
 const [search,setSearch]=useState('');
 const [cart,setCart]=useState<CartLine[]>([]);
 const [customerName,setCustomerName]=useState('');
 const [note,setNote]=useState('');
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 const [success,setSuccess]=useState<{id:string;orderNo:string;totalCents:number}|null>(null);
 const [paymentStatus,setPaymentStatus]=useState<'unpaid'|'paid'|'cancelled'>('unpaid');
 const [email,setEmail]=useState('');
 const [password,setPassword]=useState('');
 const [branches,setBranches]=useState<Branch[]>([]);
 const [branchId,setBranchId]=useState('');
 const [deviceName,setDeviceName]=useState('Front kiosk');
 const [bg,setBg]=useState(()=>localStorage.getItem(bgKey)||'sage');
 const [image,setImage]=useState(()=>localStorage.getItem(imageKey)||'');
 const [connection,setConnection]=useState(navigator.onLine);
 const [lastOrderKey,setLastOrderKey]=useState<string|null>(null);
 const fetchMenu=useCallback(async(currentToken:string)=>{
  try {const value=await call<Menu>('/api/kiosk/menu',currentToken);setMenu(value);setError('');}
  catch(e){setMenu(null);setError((e as Error).message);}
 },[]);
 useEffect(()=>{if(token)void fetchMenu(token);},[token,fetchMenu]);
 useEffect(()=>{const on=()=>setConnection(true),off=()=>setConnection(false);
  window.addEventListener('online',on);window.addEventListener('offline',off);
  return ()=>{window.removeEventListener('online',on);window.removeEventListener('offline',off);};},[]);
 const categories=useMemo(()=>['All',...new Set(menu?.products.map(p=>p.category)||[])], [menu]);
 const products=useMemo(()=>menu?.products.filter(p=>(category==='All'||p.category===category)&&p.name.toLowerCase().includes(search.toLowerCase()))||[],[menu,category,search]);
 const total=cart.reduce((a,l)=>a+l.product.price*l.quantity,0);
 const qty=cart.reduce((a,l)=>a+l.quantity,0);
 const add=useCallback((product:Product)=>setCart(old=>{
  const i=old.findIndex(line=>line.product.id===product.id);
  return i<0?[...old,{id:crypto.randomUUID(),product,quantity:1}]:old.map((line,j)=>j===i?{...line,quantity:Math.min(20,line.quantity+1)}:line);
 }),[]);
 const adjust=useCallback((id:string,delta:number)=>setCart(old=>old.map(l=>l.id===id?{...l,quantity:Math.max(0,Math.min(20,l.quantity+delta))}:l).filter(l=>l.quantity>0)),[]);
 const setupLogin=async(e:FormEvent)=>{
  e.preventDefault();setBusy(true);setError('');
  try{
   const session=await call<{branches:Branch[]}>('/api/auth/login','', 'POST',{email,password});
   setBranches(session.branches);setBranchId(session.branches[0]?.id||'');setPassword('');
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 };
 const pair=async()=>{
  if(!branchId||!deviceName.trim())return;
  setBusy(true);setError('');
  try{
   const result=await call<{deviceToken:string}>('/api/ops/kiosk-devices','', 'POST',{branchId,name:deviceName.trim()});
   localStorage.setItem(tokenKey,result.deviceToken);setToken(result.deviceToken);
   setView('welcome');setBranches([]);setEmail('');setPassword('');
   await call('/api/auth/logout','', 'POST').catch(()=>undefined);
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 };
 const place=async()=>{
  if(!menu||!cart.length||!connection)return;
  setBusy(true);setError('');
  // Retain the same request key after a network timeout, preventing duplicate kiosk orders.
  const requestId=lastOrderKey||crypto.randomUUID();setLastOrderKey(requestId);
  try{
   const result=await call<{id:string;orderNo:string;totalCents:number}>('/api/kiosk/orders',token,'POST',{
     clientRequestId:requestId,serviceType:service,customerName,note,
     pickupAt:pickupMode==='later'&&pickupAt?new Date(pickupAt).toISOString():null,items:cart.map(l=>({productId:l.product.id,quantity:l.quantity}))});
   setSuccess(result);setPaymentStatus('unpaid');setView('success');setCart([]);setCustomerName('');setNote('');setLastOrderKey(null);
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 };
 useEffect(()=>{
   if(view!=='success'||!success||!token)return;
   let active=true;
   const refresh=async()=>{try{const result=await call<{payment_status:'unpaid'|'paid'|'cancelled'}>(`/api/kiosk/orders/${success.id}`,token);if(active)setPaymentStatus(result.payment_status);}catch{/* status polling is best effort */}};
   void refresh();const timer=setInterval(()=>void refresh(),8000);
   return()=>{active=false;clearInterval(timer);};
 },[view,success,token]);
 const end=()=>{setView('welcome');setSuccess(null);setCart([]);setLastOrderKey(null);setError('');};
 const customiseImage=(file?:File)=>{
  if(!file)return;
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>4*1024*1024){setError('Use JPG / PNG / WEBP up to 4 MB.');return;}
  const reader=new FileReader();reader.onload=()=>{
   const source=String(reader.result||'');const pic=new Image();pic.onload=()=>{
    const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=720;
    const ctx=canvas.getContext('2d');if(!ctx)return;
    const scale=Math.max(1280/pic.width,720/pic.height);const w=pic.width*scale,h=pic.height*scale;
    ctx.drawImage(pic,(1280-w)/2,(720-h)/2,w,h);
    try{const compressed=canvas.toDataURL('image/jpeg',0.72);localStorage.setItem(imageKey,compressed);setImage(compressed);setError('');}
    catch{setError('Image cannot be stored on this kiosk.');}
   };pic.src=source;
  };reader.readAsDataURL(file);
 };
 return <main className={`vertical-shell kiosk-shell bg-${bg}`} style={view==='welcome'&&image?{backgroundImage:`linear-gradient(100deg,rgba(6,24,25,.86),rgba(6,24,25,.25)),url(${image})`}:undefined}>
  <div className="pilot-banner">PILOT / TEST ONLY — cash settlement is not linked to the main POS financial ledger.</div>
  <header className="vertical-header">
   <strong className="vertical-brand">POS <span>AU</span> · Kiosk</strong>
   <span className="vertical-branch">{menu?.branchName||translate('Self Order')}</span>
   <div className="vertical-header-end"><LanguageSwitcher />
    {!connection?<span className="offline-pill">{translate("Offline")}</span>:<span className="online-pill">{translate("Online")}</span>}
    {view!=='setup'&&<button className="subtle-button" onClick={()=>{if(!cart.length)end();else if(confirm(translate('Clear this order?'))) end();}}>{translate("Home")}</button>}
   </div>
  </header>
  {view==='setup'&&<section className="kiosk-setup vertical-card">
   <h1>{t.setup}</h1><p className="muted">{translate("Manager authorization required to pair this Kiosk. Device tokens expire after 30 days.")}</p>
   {!branches.length?<form onSubmit={e=>void setupLogin(e)} className="vertical-form"><label>{translate("Email")}<input type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)}/></label><label>{translate("Password")}<input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/></label><button className="primary-touch" disabled={busy}>{t.login}</button></form>
   :<div className="vertical-form"><label>{translate("Branch")}<select value={branchId} onChange={e=>setBranchId(e.target.value)}>{branches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label><label>{translate("Device name")}<input value={deviceName} onChange={e=>setDeviceName(e.target.value)}/></label>
    <div className="welcome-settings"><h3>{translate("Branding · staff only")}</h3><div className="bg-options">{(['sage','amber','midnight'] as const).map(v=><button key={v} onClick={()=>{localStorage.setItem(bgKey,v);setBg(v);}} className={`bg-option ${bg===v?'active':''}`}>{v}</button>)}</div><label className="image-upload">{translate("Upload photo")}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>customiseImage(e.target.files?.[0])}/></label></div>
    <button className="primary-touch" disabled={busy} onClick={()=>void pair()}>{t.pair}</button></div>}
   {error&&<p role="alert" className="vertical-error">{error}</p>}
  </section>}
  {view==='welcome'&&<section className="kiosk-welcome">
   <div className="kiosk-hero"><p className="eyebrow">{menu?.branchName||'POS AU'}</p><h1>{t.welcome}.</h1><p>{translate("Fresh food, made your way.")}</p>
    <div className="service-select"><button className={service==='dine_in'?'selected':''} onClick={()=>setService('dine_in')}>{t.dine}</button><button className={service==='takeaway'?'selected':''} onClick={()=>setService('takeaway')}>{t.takeaway}</button></div>
    <button className="primary-touch light" disabled={!menu||!connection} onClick={()=>setView('catalog')}>{t.start} <span aria-hidden="true">→</span></button>
   </div><aside className="welcome-lock"><small>{translate("Staff-configured Kiosk theme")}</small><button className="staff-config-link" onClick={()=>{setView('setup');setBranches([]);}}>{translate("Staff settings")}</button>
   {error&&<p className="vertical-error">{error} — ask staff to pair the kiosk again.</p>}
   </aside>
  </section>}
  {view==='catalog'&&<section className="kiosk-catalog"><div className="catalog-bar"><div><h1>{t.menu}</h1><p className="muted">{service==='dine_in'?t.dine:t.takeaway} · {t.tax}</p></div><label className="search-label"><span>⌕</span><input aria-label={translate("Search")} value={search} onChange={e=>setSearch(e.target.value)} placeholder={t.search}/></label></div>
    <div className="category-chips">{categories.map(c=><button key={c} className={category===c?'active':''} onClick={()=>setCategory(c)}>{c}</button>)}</div>
    <div className="kiosk-products">{products.map(p=><button key={p.id} className="kiosk-product vertical-card" onClick={()=>add(p)}><span className="product-emoji">{p.emoji||'🍽️'}</span><strong>{p.name}</strong><span className="muted">{p.category}</span><b>{money(p.price)}</b><span className="add-bubble">＋</span></button>)}</div>
    <footer className="sticky-bottom"><span>{qty} {translate("Items")} · <b>{money(total)}</b></span><button className="primary-touch" disabled={!qty} onClick={()=>setView('checkout')}>{t.cart} →</button></footer>
  </section>}
  {view==='checkout'&&<section className="kiosk-checkout vertical-card"><button className="subtle-button" onClick={()=>setView('catalog')}>← {t.back}</button><h1>{t.checkout}</h1><p className="muted">{t.counter} · {t.tax}</p>
   <div className="checkout-lines">{cart.map(l=><div key={l.id} className="checkout-line"><div><strong>{l.product.name}</strong><p>{money(l.product.price)} × {l.quantity}</p></div><div className="qty-stepper"><button aria-label={translate("Decrease")} onClick={()=>adjust(l.id,-1)}>−</button><span>{l.quantity}</span><button aria-label={translate("Increase")} onClick={()=>adjust(l.id,1)}>+</button></div><b>{money(l.product.price*l.quantity)}</b></div>)}</div>
   <label className="vertical-label">{translate("Pickup time")}<select value={pickupMode} onChange={e=>{setPickupMode(e.target.value as 'asap'|'later');setLastOrderKey(null);}}><option value="asap">{translate("As soon as possible")}</option><option value="later">{translate("Schedule pickup")}</option></select></label>
   {pickupMode==='later'&&<label className="vertical-label">{translate("Requested date & time")}<input type="datetime-local" value={pickupAt} onChange={e=>{setPickupAt(e.target.value);setLastOrderKey(null);}}/></label>}
   <label className="vertical-label">{t.name}<input value={customerName} maxLength={80} onChange={e=>setCustomerName(e.target.value)}/></label><label className="vertical-label">{t.note}<textarea value={note} maxLength={300} rows={2} onChange={e=>setNote(e.target.value)}/></label>
   <div className="checkout-total"><strong>{t.total}</strong><strong>{money(total)}</strong></div><button className="primary-touch" disabled={busy||!connection||!cart.length||(pickupMode==='later'&&!pickupAt)} onClick={()=>void place()}>{busy?'…':t.confirm}</button>
   {error&&<p role="alert" className="vertical-error">{error} — retry with same request ID to avoid duplicates.</p>}
  </section>}
  {view==='success'&&success&&<section className="kiosk-success vertical-card"><div className="check-icon">✓</div><p className="eyebrow">{t.paired}</p><h1>{success.orderNo}</h1><h2>{paymentStatus==='paid'?translate('Payment received ✓'):paymentStatus==='cancelled'?translate('Order cancelled'):t.counter}</h2><p>{paymentStatus==='paid'?translate('Your order is in the kitchen queue. Please wait for the number to be called.'):t.need}</p><div className="large-total">{money(success.totalCents)}</div><button className="primary-touch" onClick={end}>{t.again}</button></section>}
 </main>;
}
