// Set this to the deployed room server's wss:// address for GitHub Pages.
// When the server serves the game itself it provides this setting automatically.
window.FLAGHAUL_RELAY='';

// Invitations to a temporary host carry only an allowed temporary hostname.
// No code or assets are loaded from that host; only the room protocol is sent.
if(location.protocol==='https:'){
  const host=new URLSearchParams(location.search).get('roomServer')||'';
  if(/^[a-z0-9]+(?:-[a-z0-9]+)*\.(?:trycloudflare\.com|app\.lhr\.life)$/.test(host)&&host.length<128)
    window.FLAGHAUL_RELAY='wss://'+host+'/rooms';
}
