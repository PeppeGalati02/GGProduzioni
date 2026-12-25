/* Injectable state machine. Only server-gated manifest reads can grant a workspace. */
export function validManifest(v){return v&&v.schemaVersion===1&&typeof v.buildRevision==='string'&&v.buildRevision.length>0&&v.buildRevision.length<=180&&typeof v.coverageStatus==='string'&&v.coverageStatus.length>0&&v.coverageStatus.length<=120&&((typeof v.updatedAt==='string'&&!isNaN(Date.parse(v.updatedAt)))||(typeof v.updatedAt?.toDate==='function'&&!isNaN(v.updatedAt.toDate().getTime())))}
export function createFinanceController({auth,gate,workspace,notify,onReady}){
  let generation=0,active=null,keepMessage=false,unsub=null;
  function clear(){generation++;active?.destroy?.();active=null;workspace.replaceChildren();workspace.hidden=true;gate.hidden=false}
  async function logout(message='Accesso terminato. Nessun dato finanziario caricato.'){clear();keepMessage=true;notify(message,'signed-out');try{await auth.signOut()}catch{notify('Sessione non verificabile: chiudi questa scheda. Nessun dato finanziario è visibile.','error')}}
  async function changed(user){clear();const token=generation;if(!user){if(!keepMessage)notify('Accedi con Google per richiedere l’abilitazione.','signed-out');keepMessage=false;return}
    notify('Accesso Google riuscito. Verifica dell’abilitazione in corso…','checking');
    try{
      const identity=await auth.identity(user);if(token!==generation)return;
      if(!identity?.verified||identity.provider!=='google.com'||identity.uid!==user.uid){await logout('Account non verificato o non abilitato. Nessun dato disponibile.');return}
      const manifest=await auth.manifest(identity.uid);if(token!==generation)return;
      if(!validManifest(manifest)){await logout('Accesso Google riuscito. Il titolare non è ancora abilitato o il gestionale è in preparazione. Nessun dato disponibile.');return}
      notify('Abilitazione verificata. Caricamento dei dati dal server…','loading');
      const bound={uid:identity.uid,email:identity.email||'',manifest,stillCurrent:()=>token===generation&&auth.currentUid()===identity.uid};
      const mounted=await onReady(bound,()=>logout());
      if(token!==generation){mounted?.destroy?.();return}
      active=mounted;
      gate.hidden=true;workspace.hidden=false;notify('Accesso verificato.','ready');
    }catch(error){if(token!==generation)return;const code=String(error?.code||'');if(code.includes('permission-denied')||code.includes('unauthenticated'))await logout('Accesso Google riuscito. In attesa dell’abilitazione del titolare: nessun dato è disponibile.');else await logout('Verifica non disponibile in questo momento. Nessun dato è stato caricato. Riprova.')}
  }
  return {start(){unsub=auth.observe(changed)},async signIn(){notify('Apertura dell’accesso Google…','checking');try{await auth.signIn()}catch(e){const code=String(e?.code||'');notify(code.includes('popup-closed')?'Accesso annullato.':code.includes('popup-blocked')?'Il browser ha bloccato la finestra Google. Consenti il popup e riprova.':'Accesso Google non disponibile. Riprova.','signed-out')}},logout,destroy(){clear();unsub?.()}}
}
