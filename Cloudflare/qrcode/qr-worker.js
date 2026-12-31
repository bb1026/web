import QRCode from "qrcode";

function renderDocPage() {
  return `
<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
<title>二维码生成</title>
<meta property="og:title" content="www.0515364.xyz">
<meta property="og:description" content="二维码生成API QRCode API">
<meta property="og:image" content="https://www.0515364.xyz/imgs/logo.png">
<meta property="og:type" content="website">
<meta property="og:url" content="https://qr.0515364.xyz">
<style>
body {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  background: #f4f6f9;
  margin: 0;
  padding: 20px;
  color: #1e293b;
  -webkit-font-smoothing: antialiased;
}

.container {
  max-width: 600px;
  margin: 0 auto;
}

.card {
  background: white;
  padding: 24px;
  border-radius: 16px;
  margin-bottom: 20px;
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 10px 15px -3px rgba(0, 0, 0, 0.03);
  position: relative; 
}

h1 {
  margin-top: 0;
  margin-bottom: 8px;
  font-size: 24px;
  color: #0f172a;
}

h3 {
  margin-top: 0;
  margin-bottom: 12px;
  font-size: 16px;
  color: #334155;
}

p {
  margin: 0;
  color: #64748b;
  font-size: 14px;
}

.code-wrapper {
  position: relative;
}

pre {
  background: #1e293b;
  color: #f8fafc;
  padding: 14px;
  padding-right: 70px;
  border-radius: 10px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 13px;
  line-height: 1.5;
  margin: 0;
  
  white-space: pre-wrap;       
  word-wrap: break-word;       
  word-break: break-all;       
  overflow-x: hidden;          
}

.copy-btn {
  position: absolute;
  top: 8px;
  right: 8px;
  margin: 0;
  padding: 6px 10px;
  width: auto;
  font-size: 12px;
  background: rgba(255, 255, 255, 0.15);
  color: #f8fafc;
  border-radius: 6px;
  font-weight: 500;
  transition: all 0.2s;
}
.copy-btn:hover {
  background: rgba(255, 255, 255, 0.25);
}
.copy-btn.copied {
  background: #10b981;
  color: white;
}

input {
  width: 100%;
  box-sizing: border-box; 
  padding: 12px 16px;
  border-radius: 10px;
  border: 2px solid #e2e8f0;
  font-size: 15px;
  outline: none;
  transition: border-color 0.2s, box-shadow 0.2s;
  background: #f8fafc;
}

input:focus {
  border-color: #3b82f6;
  background: #fff;
  box-shadow: 0 0 0 4px rgba(59, 130, 246, 0.1);
}

.gen-btn {
  width: 100%; 
  margin-top: 12px;
  padding: 12px 16px;
  border: none;
  background: #3b82f6;
  color: white;
  border-radius: 10px;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.2s, transform 0.1s;
}

.gen-btn:hover {
  background: #2563eb;
}

.gen-btn:active {
  transform: scale(0.98); 
}

#out {
  display: flex;
  justify-content: center;
  align-items: center;
}

img {
  margin-top: 20px;
  max-width: 100%;
  height: auto;
  border-radius: 12px;
  box-shadow: 0 4px 12px rgba(0,0,0,0.08);
  padding: 8px;
  background: white;
  border: 1px solid #e2e8f0;
}
</style>
</head>

<body>
<div class="container">

<div class="card">
<h1>QR Code API</h1>
<p>Simple QR Code generator API（二维码生成接口示例）</p>
</div>

<div class="card">
<h3>Endpoint (Custom Size & ECC 自定义尺寸与容错等级)</h3>
<h4>接口功能：生成可自定义尺寸与纠错等级的二维码</h4>

<p>用于生成可自定义尺寸与纠错等级的二维码：</p>

<div class="code-wrapper">
<pre id="ep1">/?size=500x500&ecc=H&data=hello</pre>
<button class="copy-btn" onclick="copyText('ep1', this)">Copy</button>
</div>

<p style="font-size:13px;color:#666;margin-top:8px;">
参数说明：size=尺寸（如 500x500），ecc=容错等级（L/M/Q/H），data=二维码内容
</p>
</div>

<div class="card">
<h3>Endpoint (PNG Format PNG 图片输出接口)</h3>
<h4>接口功能：输出 PNG 图片</h4>

<p>用于导出 PNG 图片格式</p>

<div class="code-wrapper">
<pre id="ep2">/?format=png&data=hello</pre>
<button class="copy-btn" onclick="copyText('ep2', this)">Copy</button>
</div>

<p style="font-size:13px;color:#666;margin-top:8px;">
说明：format=png 用于强制输出图片格式
</p>
</div>

<div class="card">
<h3>Parameters</h3>
<h4>参数说明</h4>

<div class="code-wrapper">
<pre id="params">
data   (required必须)
size   (optional可选, default 300x300)
margin (optional可选, default 1)
ecc    (optional可选, L/M/Q/H)
format (png for Image, svg for default)
</pre>
<button class="copy-btn" onclick="copyText('params', this)">Copy</button>
</div>
</div>

<div class="card">
<h3>Generate QR生成二维码</h3>
<input id="text" placeholder="Enter text or URL..." />
<button class="gen-btn" onclick="gen()">Generate QR生成</button>

<div id="out"></div>
</div>

</div>

<script>
function gen() {
  const val = document.getElementById('text').value;
  if (!val) return;

  const url = '/?data=' + encodeURIComponent(val);

  document.getElementById('out').innerHTML =
    '<img src="' + url + '" />';
}

// 一键复制核心逻辑
function copyText(elementId, btn) {
  const text = document.getElementById(elementId).innerText.trim();
  
  navigator.clipboard.writeText(text).then(() => {
    btn.innerText = 'Copied!';
    btn.classList.add('copied');
    
    setTimeout(() => {
      btn.innerText = 'Copy';
      btn.classList.remove('copied');
    }, 1500);
  }).catch(err => {
    console.error('Failed to copy: ', err);
  });
}
</script>

</body>
</html>
`;
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const data = url.searchParams.get("data");
    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET,HEAD,OPTIONS",
      "Access-Control-Allow-Headers": "*"
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders });
    }

    if (!data) {
      return new Response(renderDocPage(), {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          ...corsHeaders
        }
      });
    }

    const size = Math.min(2000, Math.max(50, parseInt((url.searchParams.get("size") || "300x300").split("x")[0], 10) || 300));
    const margin = Math.min(20, Math.max(0, parseInt(url.searchParams.get("margin") || "1", 10) || 0));
    if (data.length > 2000) {
      return new Response(JSON.stringify({ error: "data too long" }), {
        status: 400, headers: { "Content-Type": "application/json", ...corsHeaders } });
    }
    const ecc = (url.searchParams.get("ecc") || "M").toUpperCase();
    const level = ["L","M","Q","H"].includes(ecc) ? ecc : "M";
    const format = (url.searchParams.get("format") || "svg").toLowerCase();

    if (format === "png") {
      const apiUrl = `https://api.qrserver.com/v1/create-qr-code/?size=${size}&margin=${margin}&ecc=${level}&data=${encodeURIComponent(data)}`;
      const imgRes = await fetch(apiUrl);
      return new Response(imgRes.body, {
        headers: {
          "Content-Type": "image/png",
          "Cache-Control": "public,max-age=86400",
          ...corsHeaders
        }
      });
    } else {
      let svg;
      try {
        svg = await QRCode.toString(data, {
        type: "svg",
        width: size,
        margin,
        errorCorrectionLevel: level
        });
      } catch (e) {
        return new Response(JSON.stringify({ error: "cannot encode data" }), {
          status: 400, headers: { "Content-Type": "application/json", ...corsHeaders } });
      }
      return new Response(svg, {
        headers: {
          "Content-Type": "image/svg+xml; charset=utf-8",
          "Cache-Control": "public,max-age=86400",
          ...corsHeaders
        }
      });
    }
  }
};
