// weather-ics Worker: multi-city weather calendar subscription for 0515364.xyz
// /calendar/weather.ics                         -> Singapore + Putian, 7 days
// /calendar/weather.ics?city=singapore,putian   -> preset cities (comma separated)
// /calendar/weather.ics?city=厦门,福州            -> any city name (geocoded via OpenStreetMap)
// /calendar/weather.ics?loc=1.3521,103.8198,新加坡;25.43,119.01,莆田 -> custom coordinates
// /calendar/weather.ics?city=singapore&days=10  -> forecast days (1-10)
// Weather data: MET Norway locationforecast (free, no key). One all-day event per city per day.
const PRESETS = {
  singapore: {name:"新加坡", lat:1.3521, lon:103.8198},
  "新加坡": {name:"新加坡", lat:1.3521, lon:103.8198},
  putian: {name:"莆田", lat:25.431, lon:119.007},
  "莆田": {name:"莆田", lat:25.431, lon:119.007},
  xiamen: {name:"厦门", lat:24.4798, lon:118.0894},
  "厦门": {name:"厦门", lat:24.4798, lon:118.0894},
  fuzhou: {name:"福州", lat:26.0745, lon:119.2965},
  "福州": {name:"福州", lat:26.0745, lon:119.2965},
  quanzhou: {name:"泉州", lat:24.8741, lon:118.6757},
  "泉州": {name:"泉州", lat:24.8741, lon:118.6757}
};
const SYMBOLS = {
  clearsky:["☀️","晴"], fair:["🌤️","晴间多云"], partlycloudy:["⛅","多云"], cloudy:["☁️","阴"],
  fog:["🌫️","雾"], lightrainshowers:["🌦️","小阵雨"], rainshowers:["🌦️","阵雨"], heavyrainshowers:["🌧️","大阵雨"],
  lightrain:["🌦️","小雨"], rain:["🌧️","雨"], heavyrain:["🌧️","大雨"],
  lightsleetshowers:["🌨️","雨夹雪"], sleetshowers:["🌨️","雨夹雪"], heavysleetshowers:["🌨️","雨夹雪"],
  lightsleet:["🌨️","雨夹雪"], sleet:["🌨️","雨夹雪"], heavysleet:["🌨️","雨夹雪"],
  lightsnowshowers:["🌨️","小阵雪"], snowshowers:["🌨️","阵雪"], heavysnowshowers:["❄️","大阵雪"],
  lightsnow:["🌨️","小雪"], snow:["❄️","雪"], heavysnow:["❄️","大雪"],
  rainshowersandthunder:["⛈️","雷阵雨"], rainandthunder:["⛈️","雷雨"], heavyrainandthunder:["⛈️","大雷雨"],
  lightrainshowersandthunder:["⛈️","雷阵雨"], heavyrainshowersandthunder:["⛈️","大雷阵雨"],
  lightrainandthunder:["⛈️","雷雨"], sleetshowersandthunder:["⛈️","雷雨夹雪"], snowshowersandthunder:["⛈️","雷阵雪"],
  sleetandthunder:["⛈️","雷雨夹雪"], snowandthunder:["⛈️","雷雪"]
};
const UA = "0515364.xyz weather-calendar (contact@0515364.xyz)";
function pad2(n){return String(n).padStart(2,"0");}
function escapeText(s){return String(s).replace(/\\/g,"\\\\").replace(/;/g,"\\;").replace(/,/g,"\\,").replace(/\n/g,"\\n");}
async function geocode(name){
  const url = "https://nominatim.openstreetmap.org/search?q="+encodeURIComponent(name)+"&format=json&limit=1&accept-language=zh";
  const res = await fetch(url,{headers:{"User-Agent":UA}, cf:{cacheTtl:2592000, cacheEverything:true}});
  if(!res.ok) throw new Error("geocode "+res.status);
  const data = await res.json();
  if(!data.length) throw new Error("找不到城市："+name);
  return {name, lat:Number(data[0].lat), lon:Number(data[0].lon)};
}
async function resolveCities(url){
  const cities = [];
  const loc = url.searchParams.get("loc");
  if(loc){
    for(const part of loc.split(";").map(s=>s.trim()).filter(Boolean)){
      const [lat,lon,...rest] = part.split(",");
      cities.push({name:rest.join(",")||(lat+","+lon), lat:Number(lat), lon:Number(lon)});
    }
  }
  const cityParam = url.searchParams.get("city") || url.searchParams.get("cities");
  if(cityParam){
    for(const raw of cityParam.split(/[,，]/).map(s=>s.trim()).filter(Boolean)){
      const preset = PRESETS[raw.toLowerCase()] || PRESETS[raw];
      cities.push(preset ? {...preset} : await geocode(raw));
    }
  }
  if(!cities.length) cities.push({...PRESETS.singapore},{...PRESETS.putian});
  return cities.slice(0,8);
}
function localDate(ms, offsetMin){
  const d = new Date(ms + offsetMin*60000);
  return d.getUTCFullYear()+"-"+pad2(d.getUTCMonth()+1)+"-"+pad2(d.getUTCDate());
}
async function cityDays(city, days, offsetMin){
  const url = "https://api.met.no/weatherapi/locationforecast/2.0/compact?lat="+city.lat.toFixed(4)+"&lon="+city.lon.toFixed(4);
  const res = await fetch(url,{headers:{"User-Agent":UA}, cf:{cacheTtl:1800, cacheEverything:true}});
  if(!res.ok) throw new Error("weather "+res.status);
  const data = await res.json();
  const series = data.properties.timeseries;
  const byDate = new Map();
  for(let i=0;i<series.length;i++){
    const entry = series[i];
    const ms = Date.parse(entry.time);
    const date = localDate(ms, offsetMin);
    if(!byDate.has(date)) byDate.set(date,{date,tmin:Infinity,tmax:-Infinity,precip:0,humidity:[],wind:0,symbol:null,symbolHour:99});
    const day = byDate.get(date);
    const inst = entry.data.instant && entry.data.instant.details;
    if(inst){
      if(typeof inst.air_temperature==="number"){
        day.tmin = Math.min(day.tmin, inst.air_temperature);
        day.tmax = Math.max(day.tmax, inst.air_temperature);
      }
      if(typeof inst.relative_humidity==="number") day.humidity.push(inst.relative_humidity);
      if(typeof inst.wind_speed==="number") day.wind = Math.max(day.wind, inst.wind_speed);
    }
    const stepH = i+1<series.length ? (Date.parse(series[i+1].time)-ms)/3600000 : 1;
    if(stepH<=1.5 && entry.data.next_1_hours && entry.data.next_1_hours.details)
      day.precip += entry.data.next_1_hours.details.precipitation_amount||0;
    else if(entry.data.next_6_hours && entry.data.next_6_hours.details)
      day.precip += entry.data.next_6_hours.details.precipitation_amount||0;
    const localHour = new Date(ms+offsetMin*60000).getUTCHours();
    const summary = (entry.data.next_6_hours&&entry.data.next_6_hours.summary) ||
                    (entry.data.next_12_hours&&entry.data.next_12_hours.summary) ||
                    (entry.data.next_1_hours&&entry.data.next_1_hours.summary);
    if(summary && Math.abs(localHour-13) < day.symbolHour){
      day.symbolHour = Math.abs(localHour-13);
      day.symbol = summary.symbol_code.replace(/_(day|night|polartwilight)$/,"");
    }
  }
  const today = localDate(Date.now(), offsetMin);
  return [...byDate.values()].filter(d=>d.date>=today && d.tmax>-Infinity).slice(0,days);
}
export default {
  async fetch(request){
    const url = new URL(request.url);
    if(request.method!=="GET" && request.method!=="HEAD")
      return new Response("Method Not Allowed",{status:405});
    let days = Number(url.searchParams.get("days")||7);
    if(!Number.isInteger(days)||days<1) days = 7;
    days = Math.min(days,10);
    const offsetMin = 480; // Asia/Singapore / Asia/Shanghai
    let cities;
    try{ cities = await resolveCities(url); }
    catch(e){ return new Response(String(e.message||e),{status:400,headers:{"Content-Type":"text/plain; charset=utf-8"}}); }
    const now = new Date();
    const dtstamp = now.getUTCFullYear()+pad2(now.getUTCMonth()+1)+pad2(now.getUTCDate())+"T"+pad2(now.getUTCHours())+"0000Z";
    const calName = "天气·"+cities.map(c=>c.name).join("+");
    const lines = ["BEGIN:VCALENDAR","PRODID:-//0515364.xyz//Weather Calendar//CN","VERSION:2.0","CALSCALE:GREGORIAN","METHOD:PUBLISH",
      "X-WR-CALNAME:"+escapeText(calName),"X-APPLE-CALENDAR-COLOR:#0A84FF","X-WR-TIMEZONE:Asia/Singapore",
      "REFRESH-INTERVAL;VALUE=DURATION:PT1H","X-PUBLISHED-TTL:PT1H",""];
    for(const city of cities){
      let forecast;
      try{ forecast = await cityDays(city, days, offsetMin); }
      catch(e){ continue; }
      for(const d of forecast){
        const [emoji,label] = SYMBOLS[d.symbol] || ["🌡️","天气"];
        const tmin = Math.round(d.tmin), tmax = Math.round(d.tmax);
        const rain = d.precip>=0.1 ? " 降雨"+d.precip.toFixed(1)+"mm" : "";
        const summary = emoji+" "+city.name+" "+label+" "+tmin+"~"+tmax+"°"+rain;
        const humidity = d.humidity.length ? Math.round(d.humidity.reduce((a,b)=>a+b,0)/d.humidity.length) : null;
        const desc = city.name+" "+d.date+"："+label+"，最低 "+tmin+"°C，最高 "+tmax+"°C，降雨量 "+d.precip.toFixed(1)+"mm"+
          (humidity!==null?"，平均湿度 "+humidity+"%":"")+"，最大风速 "+d.wind.toFixed(1)+"m/s。数据：MET Norway，订阅每小时刷新。";
        const start = d.date.replace(/-/g,"");
        const endDate = new Date(Date.parse(d.date+"T00:00:00Z")+86400000);
        const end = endDate.getUTCFullYear()+pad2(endDate.getUTCMonth()+1)+pad2(endDate.getUTCDate());
        lines.push("BEGIN:VEVENT",
          "UID:weather-"+city.lat.toFixed(3)+"-"+city.lon.toFixed(3)+"-"+start+"@0515364.xyz",
          "DTSTAMP:"+dtstamp,
          "SUMMARY:"+escapeText(summary),
          "DTSTART;VALUE=DATE:"+start,
          "DTEND;VALUE=DATE:"+end,
          "DESCRIPTION:"+escapeText(desc),
          "END:VEVENT","");
      }
    }
    lines.push("END:VCALENDAR","");
    return new Response(request.method==="HEAD"?null:lines.join("\r\n"),{headers:{
      "Content-Type":"text/calendar; charset=utf-8",
      "Content-Disposition":'inline; filename="weather.ics"',
      "Cache-Control":"public, max-age=1800",
      "Access-Control-Allow-Origin":"*"
    }});
  }
};
