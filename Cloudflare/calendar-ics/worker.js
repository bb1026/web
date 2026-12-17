// calendar-ics Worker: dynamic calendar.ics for 0515364.xyz
// /calendar/calendar.ics          -> previous + current + next year (Asia/Singapore)
// /calendar/calendar.ics?year=2028 (also ?2028, /calendar/2028.ics, /calendar/calendar2028.ics)
// Generated from calendar/js/lunarcalendar.js + calendar/js/icsdescription.js; keep in sync.
// lunarcalendar.js
const lunarInfo=[0x04bd8,0x04ae0,0x0a570,0x054d5,0x0d260,0x0d950,0x16554,0x056a0,0x09ad0,0x055d2,0x04ae0,0x0a5b6,0x0a4d0,0x0d250,0x1d255,0x0b540,0x0d6a0,0x0ada2,0x095b0,0x14977,0x04970,0x0a4b0,0x0b4b5,0x06a50,0x06d40,0x1ab54,0x02b60,0x09570,0x052f2,0x04970,0x06566,0x0d4a0,0x0ea50,0x06e95,0x05ad0,0x02b60,0x186e3,0x092e0,0x1c8d7,0x0c950,0x0d4a0,0x1d8a6,0x0b550,0x056a0,0x1a5b4,0x025d0,0x092d0,0x0d2b2,0x0a950,0x0b557,0x06ca0,0x0b550,0x15355,0x04da0,0x0a5d0,0x14573,0x052d0,0x0a9a8,0x0e950,0x06aa0,0x0aea6,0x0ab50,0x04b60,0x0aae4,0x0a570,0x05260,0x0f263,0x0d950,0x05b57,0x056a0,0x096d0,0x04dd5,0x04ad0,0x0a4d0,0x0d4d4,0x0d250,0x0d558,0x0b540,0x0b5a0,0x195a6,0x095b0,0x049b0,0x0a974,0x0a4b0,0x0b27a,0x06a50,0x06d40,0x0af46,0x0ab60,0x09570,0x04afb,0x04970,0x064b0,0x074a3,0x0ea50,0x06b58,0x05ac0,0x0ab60,0x096d5,0x092e0,0x0c960,0x0d954,0x0d4a0,0x0da50,0x07552,0x056a0,0x0abb7,0x025d0,0x092d0,0x0cab5,0x0a950,0x0b4a0,0x0baa4,0x0ad50,0x055d9,0x04ba0,0x0a5b0,0x15176,0x052b0,0x0a930,0x07954,0x06aa0,0x0ad50,0x05b52,0x04b60,0x0a6e6,0x0a4e0,0x0d260,0x0ea65,0x0d530,0x05aa0,0x076a3,0x096d0,0x04bd7,0x04ad0,0x0a4d0,0x1d0b6,0x0d250,0x0d520,0x0dd45,0x0b5a0,0x056d0,0x055b2,0x049b0,0x0a577,0x0a4b0,0x0aa50,0x1b255,0x06d20,0x0ada0];
const solarFestivals={"01-01":"元旦","05-01":"劳动节","06-01":"儿童节","10-01":"国庆节"};
const lunarFestivals={"0101":"春节","0115":"元宵节","0202":"龙抬头","0303":"上巳节","0505":"端午节","0707":"七夕节","0715":"中元节","0815":"中秋节","0909":"重阳节","1001":"寒衣节","1015":"下元节","1208":"腊八节","1223":"北方小年","1224":"南方小年"};
const otherFestivals={"01-06":"世界儿童日","01-09":"世界防治麻风日","02-02":"世界湿地日","02-04":"世界抗癌日","02-14":"情人节","03-01":"国际海豹日","03-03":"全国爱耳日","03-05":"学雷锋纪念日","03-08":"妇女节","03-12":"植树节","03-14":"白色情人节","03-20":"国际幸福日","03-21":"世界睡眠日","03-22":"世界水日","03-23":"世界气象日","04-01":"愚人节","04-07":"世界卫生日","04-22":"世界地球日","05-04":"青年节","05-12":"国际护士节","05-15":"国际家庭日","05-18":"国际博物馆日","05-31":"世界无烟日","06-05":"世界环境日","06-08":"世界海洋日","06-14":"世界献血者日","06-21":"国际瑜伽日","07-07":"七七事变","07-11":"世界人口日","08-09":"世界土著人民日","08-12":"国际青年日","08-15":"日本投降","09-03":"抗日战争胜利纪念日","09-08":"国际扫盲日","09-16":"国际臭氧层保护日","09-18":"918纪念日","09-21":"国际和平日","09-27":"世界旅游日","10-04":"世界动物日","10-10":"辛亥革命纪念日","10-16":"世界粮食日","10-24":"联合国日","11-11":"光棍节","11-20":"世界儿童日","12-01":"世界艾滋病日","12-05":"国际志愿人员日","12-10":"世界人权日","12-24":["长津湖胜利纪念日","平安夜"],"12-25":"圣诞节","12-31":"跨年夜","母亲节":{month:5,weekday:0,weekIndex:2},"父亲节":{month:6,weekday:0,weekIndex:3}};
const solarTerms=["小寒","大寒","立春","雨水","惊蛰","春分","清明","谷雨","立夏","小满","芒种","夏至","小暑","大暑","立秋","处暑","白露","秋分","寒露","霜降","立冬","小雪","大雪","冬至"];
const sTermInfo=[0,21208,42467,63836,85337,107014,128867,150921,173149,195551,218072,240693,263343,285989,308563,331033,353350,375494,397447,419210,440795,462224,483532,504758];
const zodiac=["鼠","牛","虎","兔","龙","蛇","马","羊","猴","鸡","狗","猪"];
const lunarMonthName=["正","二","三","四","五","六","七","八","九","十","冬","腊"];
const lunarDayName=["","初一","初二","初三","初四","初五","初六","初七","初八","初九","初十","十一","十二","十三","十四","十五","十六","十七","十八","十九","二十","廿一","廿二","廿三","廿四","廿五","廿六","廿七","廿八","廿九","三十"];
function lYearDays(y){let sum=348;for(let i=0x8000;i>0x8;i>>=1){sum+=(lunarInfo[y-1900]&i)?1:0;}return sum+leapDays(y);}
function leapMonth(y){return lunarInfo[y-1900]&0xf;}
function leapDays(y){return leapMonth(y)?((lunarInfo[y-1900]&0x10000)?30:29):0;}
function monthDays(y,m){return (lunarInfo[y-1900]&(0x10000>>m))?30:29;}
function sunLongitude(ms){const jd=ms/86400000+2440587.5;const T=(jd-2451545)/36525;const rad=Math.PI/180;const L0=280.46646+T*(36000.76983+0.0003032*T);const M=357.52911+T*(35999.05029-0.0001537*T);const C=(1.914602-T*(0.004817+0.000014*T))*Math.sin(M*rad)+(0.019993-0.000101*T)*Math.sin(2*M*rad)+0.000289*Math.sin(3*M*rad);const omega=125.04-1934.136*T;const lon=L0+C-0.00569-0.00478*Math.sin(omega*rad);return ((lon%360)+360)%360;}
const solarTermCache={};
function solarTerm(y,n){const key=y+"-"+n;if(solarTermCache[key])return solarTermCache[key];const target=(285+15*n)%360;let ms=31556925974.7*(y-1900)+sTermInfo[n]*60000+Date.UTC(1900,0,6,2,5);for(let i=0;i<8;i++){const diff=((target-sunLongitude(ms)+540)%360)-180;ms+=diff/0.9856*86400000;if(Math.abs(diff)<1e-6)break;}const bj=new Date(ms+8*3600*1000);const result=new Date(bj.getUTCFullYear(),bj.getUTCMonth(),bj.getUTCDate());solarTermCache[key]=result;return result;}
function getWeekday(date){return ["日","一","二","三","四","五","六"][date.getDay()];}
function solarToLunar(y,m,d){let offset,temp=0;const baseDate=new Date(Date.UTC(1900,0,31));const objDate=new Date(Date.UTC(y,m-1,d));offset=Math.floor((objDate-baseDate)/86400000);let lunarYear=1900,lunarMonth=1,lunarDay=1,isLeap=false;for(let i=1900;i<2101&&offset>0;i++){temp=lYearDays(i);if(offset-temp<0)break;offset-=temp;lunarYear++;}const leap=leapMonth(lunarYear);for(let i=1;i<13&&offset>=0;i++){if(leap>0&&i==(leap+1)&&!isLeap){--i;isLeap=true;temp=leapDays(lunarYear);}else temp=monthDays(lunarYear,i);if(isLeap&&i==(leap+1))isLeap=false;offset-=temp;if(!isLeap)lunarMonth=i;}lunarDay=offset+temp+1;if(lunarDay>monthDays(lunarYear,lunarMonth))lunarDay=lunarDay-temp;const monthName=lunarMonth<=12?lunarMonthName[lunarMonth-1]:"";const dayName=lunarDayName[lunarDay];return {lunarYear,lunarMonth,lunarDay,isLeapMonth:isLeap,monthName,dayName};}
function lunarToSolar(lunarYear,lunarMonth,lunarDay,isLeapMonth=false){let offset=0;for(let y=1900;y<lunarYear;y++)offset+=lYearDays(y);const leap=leapMonth(lunarYear);for(let m=1;m<lunarMonth;m++){offset+=monthDays(lunarYear,m);if(m===leap)offset+=leapDays(lunarYear);}if(isLeapMonth&&leap===lunarMonth)offset+=monthDays(lunarYear,lunarMonth);offset+=lunarDay-1;const baseDate=new Date(Date.UTC(1900,0,31));return new Date(baseDate.getTime()+offset*86400000);}
function getZodiac(year){return zodiac[(year-4)%12];}
function isLeapYear(year){return (year%4===0&&year%100!==0)||(year%400===0);}
function getFloatingFestival(year,month,day){for(let key of ["母亲节","父亲节"]){const fest=otherFestivals[key];if(!fest||fest.month!==month)continue;let weekdayCount=0;for(let d=1;d<=31;d++){const current=new Date(year,month-1,d);if(current.getMonth()+1!==month)break;if(current.getDay()===fest.weekday){weekdayCount++;if(weekdayCount===fest.weekIndex&&current.getDate()===day)return key;}}}return "";}
function getYearCalendar(year){const result=[];const start=new Date(year,0,1);const end=new Date(year+1,0,1);for(let d=new Date(start);d<end;d.setDate(d.getDate()+1)){const y=d.getFullYear();const m=d.getMonth()+1;const day=d.getDate();const weekday=getWeekday(d);const lunar=solarToLunar(y,m,day);const solarF=solarFestivals[toFixed(m)+"-"+toFixed(day)]||"";let lunarF=lunar.isLeapMonth?"":(lunarFestivals[toFixed(lunar.lunarMonth)+toFixed(lunar.lunarDay)]||"");if(!lunar.isLeapMonth&&lunar.lunarMonth===12){const lastDay=monthDays(lunar.lunarYear,12);if((lunar.lunarDay===29&&lastDay===29)||(lunar.lunarDay===30&&lastDay===30))lunarF="除夕";}const isLunarFestival=lunarF!=="";let otherF=[];const fixedKey=toFixed(m)+"-"+toFixed(day);if(Array.isArray(otherFestivals[fixedKey])){otherF=otherFestivals[fixedKey];}else if(typeof otherFestivals[fixedKey]==="string"){otherF=[otherFestivals[fixedKey]];}const floating=getFloatingFestival(y,m,day);if(floating)otherF.push(floating);const isOtherFestival=otherF.length>0;let term="";let isSolarTerm=false;for(let i=0;i<24;i++){const tDate=solarTerm(y,i);if(tDate.getFullYear()===y&&tDate.getDate()===day&&tDate.getMonth()+1===m){term=solarTerms[i];isSolarTerm=true;break;}}if(otherF.length>0){otherF.forEach(festName=>{result.push({date:`${y}-${toFixed(m)}-${toFixed(day)}`,weekday:`星期${weekday}`,lunarYear:lunar.lunarYear,lunarMonth:lunar.lunarMonth,lunarDay:lunar.lunarDay,lunarMonthName:lunar.monthName,lunarDayName:lunar.dayName,isLeapMonth:lunar.isLeapMonth,zodiac:getZodiac(lunar.lunarYear),isLeapYear:isLeapYear(y),leapMonth:leapMonth(y),solarFestival:solarF,isSolarFestival:solarF!=="",lunarFestival:lunarF,isLunarFestival:lunarF!=="",otherFestival:festName,isOtherFestival:true,solarTerm:term,isSolarTerm});});}else{result.push({date:`${y}-${toFixed(m)}-${toFixed(day)}`,weekday:`星期${weekday}`,lunarYear:lunar.lunarYear,lunarMonth:lunar.lunarMonth,lunarDay:lunar.lunarDay,lunarMonthName:lunar.monthName,lunarDayName:lunar.dayName,isLeapMonth:lunar.isLeapMonth,zodiac:getZodiac(lunar.lunarYear),isLeapYear:isLeapYear(y),leapMonth:leapMonth(y),solarFestival:solarF,isSolarFestival:solarF!=="",lunarFestival:lunarF,isLunarFestival:lunarF!=="",otherFestival:"",isOtherFestival:false,solarTerm:term,isSolarTerm});}}return result;}
function getDayInfo(y,m,d){const dateStr=`${y}-${toFixed(m)}-${toFixed(d)}`;const list=getYearCalendar(y).filter(x=>x.date===dateStr);if(list.length===0)return null;return list;}
function getDayInfoFirst(y,m,d){const list=getDayInfo(y,m,d);return Array.isArray(list)&&list.length?list[0]:null;}
function toFixed(n){return n<10?"0"+n:n;}
function getMonthCalendar(year,month){const yearCal=getYearCalendar(year);return yearCal.filter(d=>new Date(d.date).getMonth()+1===month);}
function getWeekCalendar(startDate){const start=new Date(startDate);const week=[];for(let i=0;i<7;i++){const d=new Date(start);d.setDate(start.getDate()+i);week.push(getDayInfo(d.getFullYear(),d.getMonth()+1,d.getDate()));}return week;}
function getYearFestivalsAndTerms(year){const allDays=getYearCalendar(year);const result=[];allDays.forEach(day=>{if(day.isSolarTerm)result.push({type:"节气",name:day.solarTerm,date:day.date,weekday:day.weekday,lunar:`${day.lunarMonthName}月${day.lunarDayName}`});if(day.isSolarFestival)result.push({type:"阳历节日",name:day.solarFestival,date:day.date,weekday:day.weekday,lunar:`${day.lunarMonthName}月${day.lunarDayName}`});if(day.isLunarFestival)result.push({type:"农历节日",name:day.lunarFestival,date:day.date,weekday:day.weekday,lunar:`${day.lunarMonthName}月${day.lunarDayName}`});if(day.isOtherFestival)result.push({type:"其他节日",name:day.otherFestival,date:day.date,weekday:day.weekday,lunar:`${day.lunarMonthName}月${day.lunarDayName}`});});return result;}
const LunarCalendar={solarToLunar,lunarToSolar,getDayInfo,getDayInfoFirst,getWeekCalendar,getMonthCalendar,getYearCalendar,getYearFestivalsAndTerms};

// icsdescription.js
// 兼容浏览器和 Scriptable

const icsEvents = [
    // 公历节日
    { summary: "元旦", description: "元旦（1月1日），公历新年，标志新一年的开始。" },
    { summary: "情人节", description: "情人节（2月14日），情侣互送礼物和表达爱意的日子。" },
    { summary: "妇女节", description: "国际妇女节（3月8日），纪念女性在社会、经济、文化和政治领域的重要贡献。" },
    { summary: "白色情人节", description:"白色情人节（3月14日），起源于日本，作为情人节的延续，通常由男性回赠礼物。"},
    { summary: "愚人节", description: "愚人节（4月1日），源于西方的民间节日，以开玩笑和恶作剧为主。"},
    
    { summary: "劳动节", description: "国际劳动节（5月1日），表彰劳动者贡献，倡导劳动权益。" },
    { summary: "护士节", description: "护士节（5月12日），表彰护士在医疗卫生事业中的贡献，弘扬敬业精神" },
    { summary: "母亲节", description: "母亲节，每年5月的第二个星期日，用于表达对母亲的敬爱与感恩。" },
    { summary: "世界无烟日", description: "世界无烟日（5月31日）：由世界卫生组织发起，呼吁人们关注吸烟危害，倡导无烟环境。"},
    { summary: "儿童节", description: "国际儿童节（6月1日），关注儿童健康成长和权利保护。" },
    
    { summary: "父亲节", description: "父亲节，每年6月的第三个星期日，用于表达对父亲的敬意和感恩。" },
    { summary: "教师节", description: "教师节（9月10日）：尊师重道，表彰教师的贡献。"},
    { summary: "万圣节", description: "万圣节（10月31日），源自西方的纪念亡灵节日，儿童会化妆“讨糖”。" },
    { summary: "感恩节", description: "感恩节（每年11月第四个星期四），起源于美国，感谢收获与祝福。" },
    { summary: "平安夜", description: "平安夜（12月24日）：圣诞节前夕，象征祥和与宁静，是家人朋友团聚祈福的夜晚。" },
    { summary: "圣诞节", description: "圣诞节（12月25日）：纪念耶稣基督诞生，庆祝爱与团聚。" },
    
    { summary: "开斋节", description: "开斋节（Hari Raya Puasa），伊斯兰教节日，标志斋戒月结束，庆祝与家人团聚。" },
    { summary: "哈芝节", description: "哈芝节（Hari Raya Haji），伊斯兰教节日，纪念亚伯拉罕献祭，举行宰牲仪式。" },
    { summary: "屠妖节", description: "屠妖节（Deepavali），印度教节日，象征光明战胜黑暗。" },
    
    // 新加坡节日
    { summary: "国庆日", description: "新加坡国庆日（8月9日），庆祝新加坡独立。", monthDay: "0809" },
    
    // 中国节日
    { summary: "植树节", description: "植树节（3月12日），鼓励人民植树造林，绿化环境。" },
    { summary: "青年节", description: "青年节（5月4日），纪念五四运动，激励青年爱国奋斗。" },
    { summary: "建党节", description: "建党节（7月1日），纪念中国共产党成立。" },
    { summary: "七七事变", description: "七七事变：1937年7月7日，日本进攻卢沟桥，引发全面抗日战争。" },
    { summary: "建军节", description: "建军节（8月1日），纪念中国人民解放军建军。" },
    
    { summary: "日本投降", description: "1945年8月15日，日本宣布无条件投降，中国抗日战争胜利纪念日。" },
    { summary: "918纪念日", description: "918事变，又称柳条湖事件，1931年9月18日，日本关东军炸毁南满铁路柳条湖段，嫁祸中国军队并迅速占领沈阳，开启全面侵占东北三省的行动。每年的9月18日，中国举行纪念活动以警示国人铭记历史。" },
    { summary: "国庆节", description: "中国国庆节（10月1日），纪念中华人民共和国成立。", monthDay: "1001" },
    { summary: "辛亥革命纪念日", description: "辛亥革命纪念日（10月10日）：纪念1911年爆发的辛亥革命，推翻清朝封建统治。"},
    { summary: "长津湖胜利纪念日", description: "长津湖战役胜利纪念日（12月24日）：纪念1950年抗美援朝第二次战役东线长津湖之战的胜利。"},

    // 农历节日（中国）
    { summary: "春节", description: "春节，农历正月初一，俗称过年，是中国最重要的传统节日。" },
    { summary: "元宵节", description: "元宵节，农历正月十五，赏花灯、吃元宵，庆祝新春延续。" },
    { summary: "龙抬头", description: "龙抬头，农历二月初二，象征春季开始，万物苏醒。" },
    { summary: "上巳节", description: "上巳节，农历三月初三，古人踏青、祭祀和祈福的传统节日。" },
    
    { summary: "端午节", description: "端午节，农历五月初五，纪念屈原，赛龙舟、吃粽子的传统节日。" },
    { summary: "七夕节", description: "七夕节，农历七月初七，牛郎织女相会的节日，也称乞巧节。" },
    { summary: "中元节", description: "中元节，农历七月十五，祭祀祖先和超度亡灵的传统节日。" },
    { summary: "中秋节", description: "中秋节，农历八月十五，赏月与团圆的传统节日。" },
    { summary: "重阳节", description: "重阳节，农历九月初九，登高、赏菊、敬老爱老的传统节日。" },
    
    { summary: "寒衣节", description: "寒衣节，农历十月初一，祭祖烧纸衣以保先人过冬。" },
    { summary: "腊八节", description: "腊八节，农历十二月初八，祭祀祖先并喝腊八粥的传统节日。" },
    { summary: "除夕", description: "除夕，农历最后一天夜晚，除旧迎新、阖家团圆的重要日子。" },
    
    // 24节气
    { summary: "立春", description: "立春，二十四节气之首，标志春季开始。" },
    { summary: "雨水", description: "雨水，表示降水开始，气温回升，农事活动开始。" },
    { summary: "惊蛰", description: "惊蛰，春雷始鸣，万物复苏。" },
    { summary: "春分", description: "春分，昼夜平分，春季中期，万物生长。" },
    { summary: "清明", description: "清明，气清景明，适合踏青祭祖。" },
    
    { summary: "谷雨", description: "谷雨，春季最后一个节气，雨生百谷。" },
    { summary: "立夏", description: "立夏，夏季开始，气温升高，农作物生长旺盛。" },
    { summary: "小满", description: "小满，麦类作物颗粒开始饱满，尚未成熟。" },
    { summary: "芒种", description: "芒种，麦类作物成熟，适合种植水稻。" },
    { summary: "夏至", description: "夏至，白昼最长，气温升高明显。" },
    
    { summary: "小暑", description: "小暑，表示天气开始炎热，但未到最热。" },
    { summary: "大暑", description: "大暑，一年中最热时期。" },
    { summary: "立秋", description: "立秋，秋季开始，气温逐渐下降。" },
    { summary: "处暑", description: "处暑，暑气逐渐消退。" },
    { summary: "白露", description: "白露，气温下降，草木叶上有露珠。" },
    
    { summary: "秋分", description: "秋分，昼夜平分，秋季中期。" },
    { summary: "寒露", description: "寒露，天气转凉，露水增寒。" },
    { summary: "霜降", description: "霜降，气温下降明显，出现初霜。" },
    { summary: "立冬", description: "立冬，冬季开始，万物收藏。" },
    { summary: "小雪", description: "小雪，开始降雪，但量不大。" },
    
    { summary: "大雪", description: "大雪，天气寒冷，雪量增大。" },
    { summary: "冬至", description: "冬至，白昼最短，黑夜最长，进入冬季中期。" },
    { summary: "小寒", description: "小寒，寒冷开始，气温较低。" },
    { summary: "大寒", description: "大寒，一年中最冷时期。" }
];

/**
 * 根据 SUMMARY 和可选月日获取 DESCRIPTION
 * @param {string} input - 输入标题（至少两个字）
 * @param {string} [monthDay] - 可选月日（MMDD），仅用于公历节日区分重名
 * @returns {string} description - 对应的描述，如果找不到返回输入
 */
function getDescriptionBySummary(input, monthDay) {
    if (!input || input.trim().length < 2) return input; // 最少2个字符

    // 完全匹配
    let event = icsEvents.find(ev => ev.summary === input && (!ev.monthDay || ev.monthDay === monthDay));

    // 模糊匹配
    if (!event) {
        const candidates = icsEvents.filter(ev => ev.summary.includes(input));
        if (candidates.length === 1) {
            event = candidates[0];
        } else if (candidates.length > 1) {
            // 尝试用月日区分公历节日
            if (monthDay) {
                const match = candidates.find(ev => ev.monthDay === monthDay);
                if (match) event = match;
            }
            if (!event) event = candidates[0]; // 仍然取第一个
        }
    }
    return event ? event.description : input;
}



// ---- dynamic ICS generation ----
const UID_MAP={"元旦":"yuandan","小寒":"xiaohan","腊八节":"labajie","大寒":"dahan","立春":"lichun","除夕":"chuxi","春节":"chunjie","雨水":"yushui","元宵节":"yuanxiaojie","惊蛰":"jingzhe","龙抬头":"longtaitou","春分":"chunfen","清明":"qingming","上巳节":"shangsijie","谷雨":"guyu","劳动节":"laodongjie","立夏":"lixia","小满":"xiaoman","儿童节":"ertongjie","芒种":"mangzhong","端午节":"duanwujie","夏至":"xiazhi","小暑":"xiaoshu","大暑":"dashu","七夕节":"qixijie","中元节":"zhongyuanjie","处暑":"chushu","白露":"bailu","中秋节":"zhongqiujie","秋分":"qiufen","国庆节":"guoqingjie","重阳节":"chongyangjie","霜降":"shuangjiang","寒衣节":"hanyijie","立冬":"lidong","小雪":"xiaoxue","大雪":"daxue","冬至":"dongzhi","立秋":"liqiu","寒露":"hanlu","圣诞节":"christmas","植树节":"zhishujie","青年节":"qingnianjie","教师节":"jiaoshijie","台湾光复日":"taiwan-recovery-day","新加坡国庆日":"national-day","耶稣受难日":"good-friday","卫塞节":"vesak-day","开斋节":"hari-raya-puasa","哈芝节":"hari-raya-haji","屠妖节":"deepavali"};
// Singapore movable holidays that cannot be computed from the lunar calendar.
// 2025-2027 gazetted by MOM; 2028+ are estimates until gazetted.
const SG_MOVABLE={
2025:{puasa:"2025-03-31",haji:"2025-06-07",deepavali:"2025-10-20"},
2026:{puasa:"2026-03-21",haji:"2026-05-27",deepavali:"2026-11-08"},
2027:{puasa:"2027-03-10",haji:"2027-05-17",deepavali:"2027-10-28"},
2028:{puasa:"2028-02-27",haji:"2028-05-05",deepavali:"2028-11-15",estimated:true},
2029:{puasa:"2029-02-16",haji:"2029-04-24",deepavali:"2029-11-05",estimated:true},
2030:{puasa:"2030-02-05",haji:"2030-04-14",deepavali:"2030-10-26",estimated:true}};
const FIXED_EXTRA=[["03-12","植树节"],["05-04","青年节"],["08-09","新加坡国庆日"],["09-10","教师节"],["10-25","台湾光复日"],["12-25","圣诞节"]];
function pad2(n){return String(n).padStart(2,"0");}
function fmtDate(d){return d.getUTCFullYear()+pad2(d.getUTCMonth()+1)+pad2(d.getUTCDate());}
function goodFriday(year){
  const a=year%19,b=Math.floor(year/100),c=year%100,d=Math.floor(b/4),e=b%4;
  const f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3);
  const h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4;
  const l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451);
  const month=Math.floor((h+l-7*m+114)/31),day=((h+l-7*m+114)%31)+1;
  const easter=new Date(Date.UTC(year,month-1,day));
  return new Date(easter.getTime()-2*86400000);
}
function yearEvents(year){
  const events=[];
  for(const item of LunarCalendar.getYearCalendar(year)){
    const c=[];
    if(item.isSolarFestival)c.push(item.solarFestival);
    if(item.isLunarFestival)c.push(item.lunarFestival);
    if(item.isSolarTerm)c.push(item.solarTerm);
    for(const name of c.filter(Boolean))events.push({date:item.date,name});
  }
  for(const [md,name] of FIXED_EXTRA)events.push({date:year+"-"+md,name});
  events.push({date:goodFriday(year).toISOString().slice(0,10),name:"耶稣受难日"});
  const vesak=LunarCalendar.lunarToSolar(year,4,15);
  events.push({date:vesak.toISOString().slice(0,10),name:"卫塞节"});
  const sg=SG_MOVABLE[year];
  if(sg){
    const suffix=sg.estimated?"（预计日期，以新加坡人力部公布为准）":"";
    events.push({date:sg.puasa,name:"开斋节",note:suffix});
    events.push({date:sg.haji,name:"哈芝节",note:suffix});
    events.push({date:sg.deepavali,name:"屠妖节",note:suffix});
  }
  const seen=new Set();
  return events.filter(e=>{const k=e.date+e.name;if(seen.has(k))return false;seen.add(k);return true;})
               .sort((a,b)=>a.date.localeCompare(b.date)||a.name.localeCompare(b.name));
}
function escapeText(s){return String(s).replace(/\\/g,"\\\\").replace(/;/g,"\\;").replace(/,/g,"\\,").replace(/\n/g,"\\n");}
function buildICS(years,calName){
  const dtstamp="20261217T000000Z"; // bump when event data/logic changes
  const lines=["BEGIN:VCALENDAR","PRODID:-//0515364.xyz//My Calendar//CN","VERSION:2.0","CALSCALE:GREGORIAN","METHOD:PUBLISH","X-WR-CALNAME:"+escapeText(calName),"X-APPLE-CALENDAR-COLOR:#FF9500","X-WR-TIMEZONE:Asia/Singapore","REFRESH-INTERVAL;VALUE=DURATION:PT12H","X-PUBLISHED-TTL:PT12H",""];
  for(const year of years){
    for(const e of yearEvents(year)){
      const d=new Date(e.date+"T00:00:00Z");
      const end=new Date(d.getTime()+86400000);
      const uid=(UID_MAP[e.name]||"event")+"-"+year+"@0515364.xyz";
      const desc=(getDescriptionBySummary(e.name,e.date.slice(5).replace("-",""))||e.name)+(e.note||"");
      lines.push("BEGIN:VEVENT","UID:"+uid,"DTSTAMP:"+dtstamp,"SUMMARY:"+escapeText(e.name),
        "DTSTART;VALUE=DATE:"+fmtDate(d),"DTEND;VALUE=DATE:"+fmtDate(end),
        "DESCRIPTION:"+escapeText(desc),"END:VEVENT","");
    }
  }
  lines.push("END:VCALENDAR","");
  return lines.join("\r\n");
}
function parseYear(url){
  const q=url.searchParams.get("year")||url.searchParams.get("y");
  if(q)return q;
  for(const key of url.searchParams.keys())if(/^\d{4}$/.test(key))return key;
  const m=url.pathname.match(/(\d{4})\.ics$/i);
  if(m)return m[1];
  return null;
}
export default{
  async fetch(request){
    const url=new URL(request.url);
    if(request.method!=="GET"&&request.method!=="HEAD")
      return new Response("Method Not Allowed",{status:405});
    const yearParam=parseYear(url);
    let years,calName,filename;
    if(yearParam!==null){
      const year=Number(yearParam);
      if(!Number.isInteger(year)||year<1900||year>2100)
        return new Response("年份无效，请使用 1900-2100，例如 ?year=2028",{status:400,headers:{"Content-Type":"text/plain; charset=utf-8"}});
      years=[year];calName=year+"订阅日历";filename="calendar"+year+".ics";
    }else{
      const now=new Date(Date.now()+8*3600*1000); // Asia/Singapore
      const cur=now.getUTCFullYear();
      years=[cur-1,cur,cur+1];calName="订阅日历";filename="calendar.ics";
    }
    const body=buildICS(years,calName);
    let hash=0;for(let i=0;i<body.length;i++)hash=((hash<<5)-hash+body.charCodeAt(i))|0;
    const etag='"'+years.join("-")+"-"+(hash>>>0).toString(16)+'"';
    if(request.headers.get("If-None-Match")===etag)
      return new Response(null,{status:304,headers:{ETag:etag}});
    return new Response(request.method==="HEAD"?null:body,{headers:{
      "Content-Type":"text/calendar; charset=utf-8",
      "Content-Disposition":'inline; filename="'+filename+'"',
      "Cache-Control":"public, max-age=3600",
      "ETag":etag,
      "Access-Control-Allow-Origin":"*"
    }});
  }
};
