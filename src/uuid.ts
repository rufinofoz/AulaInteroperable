// RFC 9562 UUID v5. SHA-1 se usa solo para identidad reproducible del ejercicio,
// nunca para anonimizar, autenticar, almacenar contraseñas ni garantizar seguridad.
const rotate = (n: number, k: number): number => (n << k) | (n >>> (32-k));
export function sha1(bytes: Uint8Array): Uint8Array {
  const size = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(size);
  padded.set(bytes); padded[bytes.length] = 128;
  const dv = new DataView(padded.buffer);
  const bitLength = bytes.length * 8;
  dv.setUint32(size-8, Math.floor(bitLength/0x100000000));
  dv.setUint32(size-4, bitLength>>>0);
  let h0=0x67452301,h1=0xefcdab89,h2=0x98badcfe,h3=0x10325476,h4=0xc3d2e1f0;
  const w=new Int32Array(80);
  for (let b=0;b<size;b+=64) {
    for (let i=0;i<16;i++) w[i]=dv.getInt32(b+i*4);
    for (let i=16;i<80;i++) w[i]=rotate(w[i-3]^w[i-8]^w[i-14]^w[i-16],1);
    let a=h0,c=h2,d=h3,e=h4,bb=h1;
    for (let i=0;i<80;i++) {
      let f:number,k:number;
      if(i<20){f=(bb&c)|(~bb&d);k=0x5a827999;}
      else if(i<40){f=bb^c^d;k=0x6ed9eba1;}
      else if(i<60){f=(bb&c)|(bb&d)|(c&d);k=0x8f1bbcdc;}
      else {f=bb^c^d;k=0xca62c1d6;}
      const t=(rotate(a,5)+f+e+k+w[i])|0;
      e=d; d=c; c=rotate(bb,30); bb=a; a=t;
    }
    h0=(h0+a)|0; h1=(h1+bb)|0; h2=(h2+c)|0; h3=(h3+d)|0; h4=(h4+e)|0;
  }
  const digest=new Uint8Array(20);
  const out=new DataView(digest.buffer);
  [h0,h1,h2,h3,h4].forEach((v,i)=>out.setInt32(i*4,v));
  return digest;
}
export function uuidV5(namespace: string, name: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(namespace))
    throw new Error('Namespace UUID inválido');
  const ns=Uint8Array.from(namespace.replace(/-/g,'').match(/../g)!.map(h=>parseInt(h,16)));
  const text=new TextEncoder().encode(name), data=new Uint8Array(ns.length+text.length);
  data.set(ns); data.set(text,ns.length);
  const hash=sha1(data).slice(0,16);
  hash[6]=(hash[6]&15)|0x50; hash[8]=(hash[8]&0x3f)|0x80;
  const hex=[...hash].map(n=>n.toString(16).padStart(2,'0')).join('');
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
}
