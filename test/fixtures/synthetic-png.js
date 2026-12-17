// Generated solid-color raster, unrelated to any owner's badge or identifier.
const zlib=require('node:zlib');const{crc32}=require('../../src/badge');
function chunk(type,data){const name=Buffer.from(type),out=Buffer.alloc(data.length+12);out.writeUInt32BE(data.length);name.copy(out,4);data.copy(out,8);out.writeUInt32BE(crc32(Buffer.concat([name,data])),data.length+8);return out;}
function syntheticPng(color=23){const h=Buffer.alloc(13);h.writeUInt32BE(2,0);h.writeUInt32BE(2,4);h[8]=8;h[9]=6;const row=Buffer.from([0,250,color,71,255,250,color,71,255]);return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',h),chunk('IDAT',zlib.deflateSync(Buffer.concat([row,row]))),chunk('IEND',Buffer.alloc(0))]);}
module.exports={syntheticPng,chunk};
