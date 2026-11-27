// E2E smoke via CDP — runs inside the renderer (window.sonix available).
// Reports: title, state, CLI status, layout buttons, composer, band.
const out={title:document.title};
const st=await sonix.call('state');
out.root=st.root;out.sessions=st.sessions.length;
out.cliStatus=await sonix.call('cli-status');
out.leftBtn={text:document.getElementById('toggleLeftSidebar').textContent,title:document.getElementById('toggleLeftSidebar').title};
out.rightBtn={text:document.getElementById('toggleRightSidebar').textContent,title:document.getElementById('toggleRightSidebar').title};
out.composer=!!document.getElementById('composer');
out.band=!!document.getElementById('usageBand');
out.oldSess=!!document.getElementById('oldSessions');
out.tabs=[...document.querySelectorAll('#tabs button')].map(b=>b.textContent);
return out;
