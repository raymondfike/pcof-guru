(function(){
  const store = window.__seed || {};   // path -> data
  window.__store = store; window.__calls = [];
  const lis = []; // {kind:'col'|'doc', path, fn, q}
  const clone = x => JSON.parse(JSON.stringify(x));
  const parent = p => p.split('/').slice(0,-1).join('/');
  function snapDoc(p){ return { id: p.split('/').pop(), exists: p in store, data: () => p in store ? clone(store[p]) : undefined, ref: docRef(p) }; }
  function colDocs(c, q){
    let ds = Object.keys(store).filter(p => parent(p) === c).map(snapDoc);
    (q.w||[]).forEach(([f,op,v]) => { ds = ds.filter(d => { const x = d.data()[f]; return op==='=='? x===v : op==='!='? x!==v : op==='>'? x>v : op==='<'? x<v : op==='>='? x>=v : op==='<='? x<=v : true; }); });
    if (q.o) { const [f,dir] = q.o; ds.sort((a,b)=>{ const x=a.data()[f], y=b.data()[f]; return (x>y?1:x<y?-1:0)*(dir==='desc'?-1:1); }); }
    if (q.l) ds = ds.slice(0,q.l);
    return { docs: ds, size: ds.length, empty: !ds.length, forEach: fn => ds.forEach(fn) };
  }
  function notify(p){ setTimeout(()=>lis.forEach(l => { if (l.kind==='doc' && l.path===p) l.fn(snapDoc(p)); if (l.kind==='col' && l.path===parent(p)) l.fn(colDocs(l.path,l.q)); }),0); }
  function docRef(p){ return {
    id: p.split('/').pop(), path: p,
    get: async () => snapDoc(p),
    set: async (d, o) => { store[p] = (o && o.merge && store[p]) ? Object.assign(clone(store[p]), clone(d)) : clone(d); notify(p); },
    update: async (d) => { const cur = clone(store[p]||{}); Object.entries(d).forEach(([k,v]) => { const ks=k.split('.'); let o=cur; ks.slice(0,-1).forEach(x=>{o[x]=o[x]||{}; o=o[x];}); o[ks.at(-1)]=clone(v); }); store[p]=cur; notify(p); },
    delete: async () => { delete store[p]; notify(p); },
    onSnapshot: (fn, err) => { const l={kind:'doc',path:p,fn}; lis.push(l); setTimeout(()=>fn(snapDoc(p)),0); return () => lis.splice(lis.indexOf(l),1); },
    collection: (c) => colRef(p+'/'+c)
  }; }
  function colRef(c, q){ q = q || {}; return {
    path: c, doc: id => docRef(c+'/'+(id || ('auto'+Math.random().toString(36).slice(2,10)))),
    add: async d => { const r = docRef(c+'/auto'+Math.random().toString(36).slice(2,10)); await r.set(d); return r; },
    where: (f,op,v) => colRef(c, Object.assign({}, q, { w: (q.w||[]).concat([[f,op,v]]) })),
    orderBy: (f,dir) => colRef(c, Object.assign({}, q, { o: [f,dir] })),
    limit: n => colRef(c, Object.assign({}, q, { l: n })),
    get: async () => colDocs(c,q),
    onSnapshot: (fn, err) => { const l={kind:'col',path:c,fn,q}; lis.push(l); setTimeout(()=>fn(colDocs(c,q)),0); return () => lis.splice(lis.indexOf(l),1); }
  }; }
  const db = { collection: colRef, doc: docRef };
  const mcp = { callTool: async (server, tool, args) => {
      window.__calls.push({server, tool, args: clone(args)});
      let out = {};
      if (tool === 'create_file') out = { id: 'zzfile' + window.__calls.length, title: args.title };
      if (tool === 'search_files') out = { files: (window.__driveFiles||[]) };
      if (tool === 'read_file_content') out = { content: (window.__driveContent||{})[args.fileId] || '' };
      if (tool === 'list_customers') out = { customers: [] };
      return { content: [{ type: 'text', text: JSON.stringify(out) }], structuredContent: out };
    }, listTools: async () => [] };
  const user = { id: async () => 'u-ray', isOwner: async () => true, canEdit: async () => true, me: async () => ({ id: 'u-ray', name: 'Ray' }), name: async () => 'Ray', email: async () => 'ray@example.com' };
  window.claude = { use: async k => k==='db' ? db : k==='mcp' ? mcp : k==='user' ? user : null };
})();
