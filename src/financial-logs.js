  // Monetary log titles are discovered from /torn/logtypes at runtime. Torn's
  // public OpenAPI documents dynamic data/params, not a universal amount schema.
  // Never assign undocumented numerical log IDs or equate points with dollars.
  function financialDomain(title) {
    const t=String(title||'').toLowerCase();
    if(/\bgym\b/.test(t)&&/\b(member(?:ship)?|unloc(?:k|ked)|join(?:ed)?|purchas(?:e|ed)|bought|paid)\b/.test(t))return 'Gym Memberships';
    if(/\b(?:education|course)\b/.test(t)&&/\b(?:start(?:ed)?|enrol(?:l|led|ment)?|register(?:ed)?|paid|purchas(?:e|ed)|fee)\b/.test(t))return 'Education';
    if(/\b(?:racing|race|car|garage)\b/.test(t)&&/\b(?:upgrade|purchas(?:e|ed)|buy|bought|entry fee|registration fee|paid)\b/.test(t))return 'Racing';
    if(/\b(?:casino|roulette|blackjack|poker|slots?|bookie|lottery|high.low|wheel of|keno|craps)\b/.test(t))return 'Gambling';
    if(/\b(?:stock|shares?|dividend)\b/.test(t))return 'Stocks / Investing';
    if(/\b(?:property|estate|rental|landlord|rent|upkeep)\b/.test(t))return 'Property';
    if(/\b(?:bank|investment)\b/.test(t)&&/\b(?:interest|deposit|withdraw|invest|matur(?:e|ed|ing|ity)?|renew|collect|received|paid|cash)\b/.test(t))return 'Banking';
    // Seasonal "egg hunt" and similar events are not South Africa hunting.
    if(/\bhunting\b/.test(t)||(/\bhunt(?:ed)?\b/.test(t)&&/\b(?:animal|safari|expedition|session)\b/.test(t)))return 'Hunting';
    if(/\b(?:cashier.?s? check|cashier.?s? cheque|cheque|cashier check)\b/.test(t))return 'Checks';
    if(/\bbail\b/.test(t))return 'Bail';
    if(/\bloan\b/.test(t))return 'Loans';
    if(/\bauction\b/.test(t))return 'Auction';
    if(/\b(?:fortune teller|fortune-teller|church|service fee|subscription|consultation fee)\b/.test(t))return 'Services';
    return '';
  }

  function financialCashField(payload,keys) {
    for(const path of keys){
      const value=nestedValue(payload,path);
      if(value==null||typeof value==='boolean'||typeof value==='object')continue;
      if(typeof value==='string'&&!/^-?\d+(?:\.\d+)?$/.test(value))continue;
      const n=Number(value);
      if(Number.isFinite(n)&&Math.abs(n)>0)return {path,value:Math.abs(n)};
    }
    return null;
  }
  const CASH_OUT_KEYS=['money_spent','cash_spent','money_paid','cash_paid','money_lost','cash_lost','amount_paid','cost_total','total_cost','cost_paid','price_paid','cost','fee'];
  const CASH_IN_KEYS=['money_received','cash_received','money_gained','cash_gained','money_earned','cash_earned','money_won','cash_won','proceeds','sale_total','total_proceeds','payout','refund','interest'];
  const HUNTING_INCOME_KEYS=['income','money_gained','cash_gained','money_received','cash_received','money_earned','cash_earned'];
  const GENERAL_IN_KEYS=['money_gained','money_received','money_earned','money_won','money_rewarded','money_refunded','cash_gained','cash_received','cash_earned','cash_won','cash_rewarded','cash_refunded'];
  const GENERAL_OUT_KEYS=['money_spent','money_paid','money_lost','money_sent','cash_spent','cash_paid','cash_lost','cash_sent'];
  // The cash key must identify its currency and direction. Generic "amount",
  // "cost", "income", "points", "balance" or "value" are NOT proof of dollars.
  function generalCashField(payload,keys) {
    const accepted=new Set(keys);
    const safeContainers=new Set(['transaction','payment','result','outcome','reward','cash','money','financial','finance']);
    const fields=flattenNumericFields(payload);
    for(const key of keys){
      const matched=fields.find(row=>{
        const parts=String(row.path||'').split('.');
        if(parts.at(-1)!==key||!accepted.has(key)||parts.length>3)return false;
        return parts.slice(0,-1).every(p=>safeContainers.has(p));
      });
      if(matched&&Number.isFinite(matched.value)&&matched.value>0)return {path:matched.path,value:matched.value};
    }
    return null;
  }
  function nonCashFinancialTitle(title) {
    const s=String(title||'');
    // Points market purchases really use dollars; other points/credits are
    // generally noncash currencies unless a dedicated domain proves otherwise.
    if(/\bpoints? market\b/i.test(s))return false;
    return /\b(?:points?|credits?|merits?|tokens?|energy|nerve|happiness|happy points?)\b/i.test(s);
  }
  // Applies only if no verified domain or explicitly mapped transaction owns
  // the event. One in/out row per source-log ID prevents alias double counts.
  function parseGeneralCashFlowEntry(entry) {
    const title=String(entry?.details?.title||'');
    if(nonCashFinancialTitle(title)||isMissionCreditPurchase(title))return [];
    const payload={...(entry?.params||{}),...(entry?.data||{})};
    const inField=generalCashField(payload,GENERAL_IN_KEYS);
    const outField=generalCashField(payload,GENERAL_OUT_KEYS);
    if(!inField&&!outField)return [];
    const id='cashlog:'+String(entry?.id||''),timestamp=Number(entry?.timestamp)||0,logId=Number(entry?.details?.id)||0;
    const category=String(entry?.details?.category||'');
    const make=(direction,field,suffix)=>({id:id+(inField&&outField?':'+suffix:''),timestamp,direction,amount:field.value,
      category:cashFlowCategory(title+' '+category,direction),source:'Torn Log',title:title||'Cash transaction',
      detail:'Explicit cash field: '+field.path,logId,field:field.path,transfer:false});
    const rows=[];
    if(outField)rows.push(make('out',outField,'out'));
    if(inField)rows.push(make('in',inField,'in'));
    return rows;
  }
  function huntingMissingCashComponent(entry) {
    if(financialDomain(entry?.details?.title)!=='Hunting')return '';
    const payload={...(entry?.params||{}),...(entry?.data||{})};
    // Zero is an observed amount, not a missing field. Only missing or invalid
    // numeric components require a Data Quality review.
    const known=keys=>keys.some(k=>{
      const v=nestedValue(payload,k);
      return v!=null&&v!==''&&typeof v!=='boolean'&&typeof v!=='object'&&Number.isFinite(Number(v))&&Number(v)>=0;
    });
    const hasCost=known(['money_spent','cash_spent','money_paid','cash_paid','cost','fee']);
    const hasIncome=known(HUNTING_INCOME_KEYS);
    if(hasCost&&!hasIncome)return 'income';
    if(hasIncome&&!hasCost)return 'cost';
    return '';
  }

  // A matched domain owns the event, including when no reliable amount can be read:
  // this prevents older fuzzy generic rules from reversing a property sale or
  // counting a race-point upgrade as a dollar expense.
  function parseDomainCashFlowEntry(entry) {
    const title=String(entry?.details?.title||''),domain=financialDomain(title);
    if(!domain)return null;
    const s=title.toLowerCase(),payload={...(entry?.params||{}),...(entry?.data||{})};
    const logId=Number(entry?.details?.id)||0,base='cashlog:'+String(entry?.id||'');
    const timestamp=Number(entry?.timestamp)||0,rows=[];
    const out=keys=>financialCashField(payload,keys),incoming=keys=>financialCashField(payload,keys);
    const add=(direction,field,category=domain,kind='cash')=>{
      if(!field||!(field.value>0))return;
      rows.push({id:base+':'+kind,timestamp,direction,amount:field.value,category,source:'Torn Log',
        title,detail:(field.path.includes(' - ')?'Calculated from ':'Verified ')+field.path+' field',logId,field:field.path,
        transfer:direction.startsWith('transfer')});
    };
    if(domain==='Gym Memberships'){
      if(/\b(?:membership|unlock|join|purchase|bought|paid)\b/.test(s))add('out',out([...CASH_OUT_KEYS,'price','amount'])); 
    }else if(domain==='Education'){
      if(!/\b(?:finish|complete|graduate|cancel)\b/.test(s))add('out',out([...CASH_OUT_KEYS,'price','amount']));
    }else if(domain==='Racing'){
      // Racing points and car stat upgrades are not dollar flows without a cash field.
      add('out',out(['money_spent','cash_spent','money_paid','cash_paid','amount_paid','price_paid','cash_cost']));
    }else if(domain==='Gambling'){
      const netOut=out(['money_lost','cash_lost','money_spent','cash_spent']);
      const netIn=incoming(['money_gained','cash_gained','money_won','cash_won']);
      if(netOut||netIn){add('out',netOut);add('in',netIn);}
      else{
        const stake=out(['bet','wager','stake','bet_amount','wager_amount']);
        const gross=incoming(['payout','gross_payout','total_payout']);
        if(stake&&gross){add('out',stake,domain,'stake');add('in',gross,domain,'payout');}
        else if(stake&&/\b(?:bet placed|wager placed|lost|loss)\b/.test(s))add('out',stake);
        // "winnings" may mean net profit rather than a gross payout; review.
      }
    }else if(domain==='Stocks / Investing'){
      if(/\b(?:dividend|benefit)\b/.test(s))add('in',incoming([...CASH_IN_KEYS,'amount']),domain);
      else if(/\b(?:sold|sell|sale)\b/.test(s))add('transfer-in',incoming(['money_received','cash_received','proceeds','sale_total','total_proceeds','amount_received','total_sale','sale_price']),domain);
      else if(/\b(?:bought|buy|purchase|purchased)\b/.test(s))add('transfer-out',out([...CASH_OUT_KEYS,'amount_paid','total_price']),domain);
    }else if(domain==='Property'){
      if(/\b(?:sale|sold|sell)\b/.test(s)){
        // A property-sale "cost" can be the listing fee or property valuation.
        // Only explicitly incoming proceeds qualify as cash in.
        add('transfer-in',incoming(['money_received','cash_received','proceeds','sale_total','total_proceeds','sale_price','amount_received']),domain);
      }else if(/\b(?:purchase|purchased|bought|buy)\b/.test(s)){
        add('transfer-out',out([...CASH_OUT_KEYS,'amount_paid','purchase_price']),domain);
      }else if(/\b(?:upkeep|repair|staff fee|maintenance)\b/.test(s)){
        add('out',out([...CASH_OUT_KEYS,'amount']),domain);
      }else if(/\b(?:received|collected|earned|landlord|rental income|rent income)\b/.test(s)){
        add('in',incoming(['rent','rent_received','money_received','cash_received','amount_received','payment_received']),domain);
      }else if(/\b(?:paid|charged|tenant)\b/.test(s)){
        add('out',out(['rent','rent_paid',...CASH_OUT_KEYS,'amount_paid']),domain);
      }
    }else if(domain==='Banking'){
      if(/\b(?:interest|matur(?:e|ed|ing|ity)?|completed|expired)\b/.test(s)){
        add('in',incoming(['interest','interest_earned','interest_paid','money_interest']),domain,'interest');
        // Principal is money returned, not earnings. Require a separate principal field.
        add('transfer-in',incoming(['principal_returned','principal_received','principal']),domain,'principal');
      }else if(/\b(?:withdraw|collect)\b/.test(s)){
        add('transfer-in',incoming(['money_received','cash_received','withdrawn','withdrawal','amount']),domain);
      }else if(/\b(?:deposit|invest)\b/.test(s)){
        add('transfer-out',out(['money_spent','cash_spent','deposit','invested','amount_paid','amount']),domain);
      }
    }else if(domain==='Hunting'){
      // Log 6020 has {cost, income, ...skill fields}; income is cash earned
      // from the animals sold, not a skill value or points balance.
      add('out',out(['money_spent','cash_spent','money_paid','cash_paid','cost','fee']),domain,'cost');
      add('in',incoming(HUNTING_INCOME_KEYS),domain,'reward');
    }else if(domain==='Checks'){
      if(/\b(?:cash(?:ed|ing)|redeem(?:ed)?|receive(?:d)?)\b/.test(s))add('transfer-in',incoming(['money_received','cash_received','value','amount']),domain);
      else if(/\b(?:issued|bought|purchase|created|sent|paid)\b/.test(s))add('transfer-out',out(['money_spent','cash_spent','cost','value','amount_paid','amount']),domain);
    }else if(domain==='Bail'){
      if(/\b(?:paid|payment|posted|posting)\b/.test(s))add('out',out([...CASH_OUT_KEYS,'bail','amount']),domain);
    }else if(domain==='Loans'){
      if(/\b(?:repay(?:ment|ments|ing|ed)?|paid back|payment)\b/.test(s)){
        const interest=out(['interest_paid','interest']);
        const principal=out(['principal_paid','principal_repaid','principal']);
        const total=out(['total_paid','repayment','money_spent','amount_paid','amount']);
        if(interest)add('out',interest,domain,'interest');
        if(principal)add('transfer-out',principal,domain,'principal');
        else if(total&&interest&&total.value>=interest.value)
          add('transfer-out',{path:total.path+' - '+interest.path,value:total.value-interest.value},domain,'principal');
        else if(total&&!interest)add('transfer-out',total,domain,'principal');
      }else if(/\b(?:borrowed|received|taken|issued)\b/.test(s)){
        add('transfer-in',incoming(['money_received','cash_received','principal','amount_received','amount']),domain);
      }
    }else if(domain==='Auction'){
      if(/\b(?:listing fee|auction fee|tax|commission)\b/.test(s))add('out',out(['fee','fees','listing_fee','commission','tax','money_spent','cash_spent','cost']),domain);
      // Auction item buy/sell is already owned by the item/FIFO parser.
    }else if(domain==='Services'){
      if(/\b(?:paid|purchased|purchase|donat|fee|subscription)\b/.test(s))add('out',out([...CASH_OUT_KEYS,'price','amount']),domain);
    }
    if(rows.length===1)rows[0].id=base;
    return rows;
  }

  function financialAuditCandidate(entry) {
    const title=String(entry?.details?.title||''),domain=financialDomain(title);
    if(!domain){
      const p={...(entry?.params||{}),...(entry?.data||{})};
      return !!generalCashField(p,GENERAL_IN_KEYS)||!!generalCashField(p,GENERAL_OUT_KEYS);
    }
    if(domain==='Gym Memberships'||domain==='Education'||domain==='Racing'||domain==='Stocks / Investing'||domain==='Loans'||domain==='Bail')return true;
    const p={...(entry?.params||{}),...(entry?.data||{})};
    return !!financialCashField(p,[...CASH_OUT_KEYS,...CASH_IN_KEYS,'rent','bet','stake','wager','amount','value','principal','winnings'])||
      /\b(?:purchase|paid|fee|sale|sold|rent|interest|winnings|deposit|withdraw|payment|income)\b/i.test(title);
  }

  // Draft v0.5.14. Keep faction money separate from wallet earnings and treasury.
  function factionInteger(v) {
    if(typeof v==='string'&&!/^-?\d+$/.test(v))return null;
    if(typeof v!=='number'&&typeof v!=='string')return null;
    const n=Number(v);return Number.isSafeInteger(n)?n:null;
  }
  function factionField(payload,keys) {
    const fields=keys.filter(k=>Object.prototype.hasOwnProperty.call(payload,k)).map(k=>({path:k,value:factionInteger(payload[k])}));
    if(!fields.length||fields.some(f=>f.value===null)||fields.some(f=>f.value!==fields[0].value))return null;
    return fields[0];
  }
  // Do not silently overwrite conflicting values across data and params.
  function factionEntryField(entry,keys) {
    const fields=[];
    for(const payload of [entry?.params,entry?.data]){
      if(!payload||typeof payload!=='object')continue;
      for(const path of keys)if(Object.prototype.hasOwnProperty.call(payload,path))fields.push({path,value:factionInteger(payload[path])});
    }
    if(!fields.length||fields.some(f=>f.value===null||f.value!==fields[0].value))return null;
    return fields[0];
  }
  function factionEvent(entry) {
    const id=Number(entry?.details?.id)||0,title=String(entry?.details?.title||''),t=title.toLowerCase(),p={...(entry?.params||{}),...(entry?.data||{})};
    const known=[6735,6736,6795,6810,6811].includes(id);
    if(!known&&(!/\bfaction\b/.test(t)||/\b(?:points?|items?|loan|armory|armoury)\b/.test(t)))return null;
    let kind='',keys=[],direction='',category='',delta=null,reason='';
    if(id===6735||id===6810){kind='officer';keys=['money_given'];reason='Faction distribution: personal funding is not established';}
    else if(id===6736){kind='withdrawal';keys=['money_given'];direction='transfer-in';category='Faction Transfer';}
    else if(id===6811){kind='payday';keys=['money_given'];direction='in';category='Faction Income';delta=0;}
    else if(id===6795){kind='payout';keys=['balance_change'];direction='in';category='Faction Income';}
    else if(/\b(?:deposit|deposited|withdraw|withdrawal|withdrawn)\b/.test(t)&&/\b(?:money|cash|bank|vault)\b/.test(t)){
      const withdrawal=/\b(?:withdraw|withdrawal|withdrawn)\b/.test(t);
      kind=withdrawal?'withdrawal':'deposit';direction=withdrawal?'transfer-in':'transfer-out';category='Faction Transfer';
      keys=withdrawal?['money','money_given','money_withdrawn','cash_withdrawn','money_received','cash_received','amount']:['money','money_deposited','cash_deposited','money_spent','money_sent','cash_spent','cash_sent','amount'];
    }else if(/\b(?:donate|donated|donation)\b/.test(t)&&/\b(?:money|cash)\b/.test(t)){
      kind='donation';keys=['money','money_donated','cash_donated','money_spent','amount'];direction='out';category='Faction Expense';delta=0;
    }else if(/\b(?:balance|payout|payday|money|cash)\b/.test(t)){
      kind='unknown';keys=['balance_change','money_given','money'];reason='Faction event has no verified personal accounting rule';
    }else return null;
    const field=factionEntryField(entry,keys);
    if(!field)return {rows:[],audit:{kind,reason:reason||'Missing, conflicting or invalid faction money amount',field:keys.join(' / '),amountKnown:false,amount:0}};
    const amount=field.value;
    if(reason||amount<0)return {rows:[],audit:{kind,reason:reason||'Signed negative faction adjustment: reason not established',field:field.path,amountKnown:true,amount:Math.abs(amount),signedAmount:amount}};
    if(amount===0)return {rows:[],audit:null};
    if(kind==='deposit'||kind==='payout')delta=amount;
    if(kind==='withdrawal')delta=-amount;
    // Unique API log IDs are canonical; never deduplicate unrelated equal payments.
    // A payout reference is only useful when a live schema establishes its semantics.
    return {rows:[{id:'cashlog:'+String(entry.id),timestamp:Number(entry.timestamp)||0,direction,category,amount,source:'Torn Log',title,logId:id,field:field.path,transfer:direction.startsWith('transfer'),factionKind:kind,factionBalanceDelta:delta}],audit:null};
  }
  function factionBalance(snap) {
    if(!snap?.money||!Object.prototype.hasOwnProperty.call(snap.money,'faction'))return null;
    if(snap.money.faction===null)return 0;
    return factionInteger(snap.money.faction?.money);
  }
  function adjustedFactionNetWorth(snap) {
    const total=factionInteger(snap?.networth?.total),balance=factionBalance(snap);
    if(total===null||balance===null)return null;
    // Defensive against future API schema changes: do not add twice if included.
    if(Object.prototype.hasOwnProperty.call(snap.networth.money||{},'faction'))return null;
    const adjusted=total+balance;return Number.isSafeInteger(adjusted)?adjusted:null;
  }
  function factionReconciliation(first,last,rows,auditRows=[]) {
    const a=factionBalance(first),b=factionBalance(last),from=factionInteger(first?.moneyObservedAt),to=factionInteger(last?.moneyObservedAt);
    if(a===null||b===null||from===null||to===null||to<=from)return null;
    if(first.money.faction===null||last.money.faction===null)return null;
    const unique=new Map();for(const row of rows||[])if(row?.id&&row.timestamp>from&&row.timestamp<=to)unique.set(row.id,row);
    const entries=[...unique.values()].filter(r=>r.factionKind&&Number.isSafeInteger(r.factionBalanceDelta));
    const recorded=entries.reduce((n,r)=>n+r.factionBalanceDelta,0),observed=b-a;
    const unresolved=(auditRows||[]).filter(r=>r.category==='Faction Accounting'&&r.timestamp>from&&r.timestamp<=to).length;
    return {from,to,recorded,observed,difference:observed-recorded,unresolved,entries:entries.length};
  }
  function factionPotentialDuplicateCount(rows) {
    // Review only: a time/amount match is not sufficient evidence to merge payments.
    const groups=new Map();for(const r of rows||[]){if(!['payout','payday'].includes(r.factionKind))continue;const key=r.timestamp+':'+r.amount;const kinds=groups.get(key)||new Set();kinds.add(r.factionKind);groups.set(key,kinds);}
    return [...groups.values()].filter(k=>k.size>1).length;
  }


  // Direct player transfers are gifts/payments, not internal account transfers.
  function directPlayerMoneyEvent(entry) {
    const logId=Number(entry?.details?.id),direction=logId===4800?'out':logId===4810?'in':null;
    if(!direction)return null;
    const p={...(entry?.params||{}),...(entry?.data||{})};
    const keys=direction==='in'?['money','money_received','cash_received']:['money','money_sent','cash_sent'];
    const f=factionEntryField(entry,keys);
    if(!f||f.value<0)return {rows:[],audit:{field:keys.join(' / '),reason:'Missing, invalid, negative or conflicting direct player money amount',amountKnown:false,amount:0}};
    if(!f.value)return {rows:[],audit:null};
    const cp=extractCounterparty(p,direction),who=cp.name|| (cp.id?'#'+cp.id:'');
    const title=(direction==='in'?'Money received':'Money sent')+(who?(direction==='in'?' from ':' to ')+who:'');
    return {rows:[{id:'cashlog:'+entry.id,timestamp:Number(entry.timestamp)||0,direction,amount:f.value,category:'Player Transfers',source:'Player Transfer',title,logId,field:f.path,transfer:false,counterpartyId:cp.id||0,counterpartyName:cp.name||''}],audit:null};
  }
  // Validate every entry before projection. The generic normalizer may drop an
  // invalid member of a multi-item payload, hiding a partial financial record.
  function directPlayerQuantity(obj,keys,fallback) {
    const values=keys.filter(k=>Object.prototype.hasOwnProperty.call(obj,k)).map(k=>factionInteger(obj[k]));
    if(!values.length)return fallback;
    return values.every(v=>v!==null&&v>0&&v===values[0])?values[0]:null;
  }
  function directPlayerItemVariant(value,defaultQty) {
    const quantityKeys=['qty','quantity','amount','count'],idKeys=['id','item_id','itemId','itemID','itemid'];
    const out=new Map();
    function add(id,qty){
      id=factionInteger(id);qty=factionInteger(qty);
      if(id===null||id<=0||qty===null||qty<=0)return false;
      const total=(out.get(id)||0)+qty;if(!Number.isSafeInteger(total))return false;
      out.set(id,total);return true;
    }
    function visit(v){
      if(typeof v==='string'||typeof v==='number')return add(v,defaultQty);
      if(Array.isArray(v))return v.length>0&&v.every(visit);
      if(!v||typeof v!=='object')return false;
      if(idKeys.some(k=>Object.prototype.hasOwnProperty.call(v,k))){
        return add(directPlayerQuantity(v,idKeys,null),directPlayerQuantity(v,quantityKeys,defaultQty));
      }
      // Explicit item-ID to quantity mappings. Reject ambiguous/unknown shapes.
      const pairs=Object.entries(v);
      return pairs.length>0&&pairs.every(([id,q])=>/^\d+$/.test(id)&&add(id,q&&typeof q==='object'&&!Array.isArray(q)?directPlayerQuantity(q,quantityKeys,null):q));
    }
    if(!visit(value))return [];
    return [...out].sort((a,b)=>a[0]-b[0]).map(([id,qty])=>({id,qty}));
  }
  function directPlayerItems(entry) {
    const sources=[entry?.params,entry?.data].filter(p=>p&&typeof p==='object');
    const keys=['items','items_sent','items_received','item','item_sent','item_received','item_id','itemid'];
    const quantityKeys=['quantity','qty','amount','count'];
    const quantities=sources.flatMap(p=>quantityKeys.filter(k=>Object.prototype.hasOwnProperty.call(p,k)).map(k=>factionInteger(p[k])));
    const q=quantities.length?quantities[0]:1;
    if(q===null||q<=0||quantities.some(v=>v!==q))return [];
    const variants=sources.flatMap(p=>keys.filter(k=>Object.prototype.hasOwnProperty.call(p,k)).map(k=>directPlayerItemVariant(p[k],q)));
    if(!variants.length||!variants[0].length||variants.some(v=>JSON.stringify(v)!==JSON.stringify(variants[0])))return [];
    return variants[0];
  }
  function directPlayerItemRows(entry) {
    const logId=Number(entry?.details?.id),direction=logId===4102?'out':logId===4103?'in':null;
    if(!direction)return [];
    const p={...(entry?.params||{}),...(entry?.data||{})},cp=extractCounterparty(p,direction);
    return directPlayerItems(entry).map(x=>({id:'playeritem:'+entry.id+':'+x.id,timestamp:Number(entry.timestamp)||0,nanostamp:entry.nanostamp?String(entry.nanostamp):undefined,type:'item',direction,itemId:x.id,qty:x.qty,logId,title:entry?.details?.title||(direction==='in'?'Item received':'Item sent'),source:'Player Transfer',counterpartyId:cp.id||0,counterpartyName:cp.name||'',message:String(p.message||'')}));
  }
  function directPlayerGiftAcquisitions(entry) {
    return directPlayerItemRows(entry).filter(r=>r.direction==='in').map(r=>({id:String(entry.id)+':'+r.itemId,logId:r.logId,timestamp:r.timestamp,nanostamp:r.nanostamp,itemId:r.itemId,side:'buy',qty:r.qty,total:0,fee:0,netTotal:0,source:'Player Transfer',title:r.title,free:true,currency:'cash',costKnown:true,proceedsKnown:true,estimated:false}));
  }
  function directPlayerAudit(entry) {
    const money=directPlayerMoneyEvent(entry);
    const id=Number(entry?.details?.id);
    if(money===null&&id!==4102&&id!==4103)return undefined;
    const issue=money?money.audit:directPlayerItems(entry).length?null:{field:'items / item',reason:'Missing, conflicting or unsupported direct item transfer quantity',amountKnown:false,amount:0};
    return issue?{id:'unmapped:'+entry.id,timestamp:Number(entry.timestamp)||0,logId:id,title:String(entry?.details?.title||''),category:'Player Transfers',...issue}:null;
  }
  function replaceDirectPlayerItemRows(previous,rows,logIds) {
    const ids=new Set((logIds||[]).map(String)),map=new Map();
    for(const row of previous||[]){const key=String(row.id),parts=key.split(':');if(parts[0]==='playeritem'&&ids.has(parts[1]))continue;map.set(key,row);}
    for(const row of rows||[])if(row?.id)map.set(String(row.id),row);
    return [...map.values()].sort((a,b)=>Number(a.timestamp)-Number(b.timestamp)||String(a.id).localeCompare(String(b.id)));
  }
  function snapshotWindowMovement(rows,from,to) {
    if(!Number.isFinite(from)||!Number.isFinite(to)||from<=0||to<=from)return null;
    const window=(rows||[]).filter(r=>Number(r.timestamp)>from&&Number(r.timestamp)<=to);
    const valued=window.filter(r=>r.impactKnown!==false&&typeof r.impact==='number'&&Number.isFinite(r.impact));
    return {net:valued.reduce((n,r)=>n+r.impact,0),valued:valued.length,unvalued:window.length-valued.length,outside:(rows||[]).length-window.length};
  }

