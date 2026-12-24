import {distinct, number, byYear, bcEdition, overlaps, csv} from './model.mjs'
const $=id=>document.getElementById(id)
const node=(tag,label,style)=>{
  const el=document.createElement(tag)
  if(label!==undefined) el.textContent=label
  if(style) el.className=style
  return el
}
const choose=(id,values,selected,format=x=>x)=>{
  $(id).replaceChildren(...values.map(v=>new Option(format(v),v)))
  if(values.includes(selected)) $(id).value=selected
  $(id).disabled=values.length===1
}
const pretty=t=>t.replace('T',' ').replace('Z','')
const fragment=new URLSearchParams(location.hash.slice(1))
let config,historyBook,status,mode,rows,exportData,fields,page=0
const labels={total:'Total',temporary:'Temporary',scheduled:'Scheduled'}
const groupName={ns:'Nova Scotia',bc:'Interior Health',sk:'Saskatchewan'}
function modeChanged(next,initial=false) {
  mode=next
  for (const key of Object.keys(groupName)) $(key).setAttribute('aria-pressed',key===mode)
  $('annual').hidden=$('metricControl').hidden=mode!=='ns'
  $('disruptions').hidden=mode==='ns'
  $('yearControl').hidden=mode==='sk'
  $('yearTitle').textContent=mode==='ns'?'Fiscal year':'Release month'
  $('search').value=''
  const list=historyBook[mode]
  const stamps=distinct(list.map(row=>row.captured)).reverse()
  choose('edition',stamps,initial?fragment.get('edition'):null,
    stamp=>mode==='sk'?list.find(r=>r.captured===stamp).edition+' · SHA':pretty(stamp))
  $('editionControl').firstChild.nodeValue=mode==='sk'?'Report time · Saskatchewan':'Archive capture · UTC'
  $('editionControl').hidden=stamps.length===1 && mode==='ns'
  if(initial && Object.hasOwn(labels,fragment.get('metric'))) $('metric').value=fragment.get('metric')
  editionChanged(initial)
}
function editionChanged(initial=false) {
  const stamp=$('edition').value
  const list=historyBook[mode]
  rows=mode==='bc'?bcEdition(list,stamp):list.find(r=>r.captured===stamp).records
  const sites=distinct(rows.map(r=>r.site))
  const years=mode==='ns'?distinct(rows.map(r=>r.year)).reverse():mode==='bc'?['All months',...distinct(rows.map(r=>r.issued.slice(0,7))).reverse()]:[]
  const preferred=initial?fragment.get('site'):$('site').value
  if(mode!=='ns') sites.unshift('All facilities')
  choose('site',sites,sites.includes(preferred)?preferred:(mode==='ns'?config.site:'All facilities'))
  choose('year',years,initial?fragment.get('year'):$('year').value)
  update()
}
function stat(label,value,note){
  const el=node('div')
  el.append(node('small',label),node('strong',value),node('span',note))
  return el
}
function bar(row,maximum,key,label){
  const el=node('button',undefined,'bar')
  const track=node('span',undefined,'track')
  for(const k of ['temporary','scheduled']) if(key==='total'||key===k){
    const piece=node('span',undefined,k)
    piece.style.width=100*row[k]/maximum+'%'
    track.append(piece)
  }
  el.title=row.site+' · '+row.year+' · '+number(row.temporary)+' temporary, '+number(row.scheduled)+' scheduled hours'
  el.append(node('span',label),track,node('b',number(row[key])))
  return el
}
function drawAnnual(){
  const site=$('site').value,year=$('year').value,key=$('metric').value
  const {series,group,point,previous,diff}=byYear(rows,site,year,key)
  exportData=series
  fields=['site','zone','type','year','temporary','scheduled','total']
  $('siteName').textContent=site
  $('rankBy').textContent=labels[key]+' hours · '+year
  const timeline=series.slice(-config.initialYears)
  const maximum=Math.max(1,...series.map(r=>r.total))
  $('trend').replaceChildren(...(timeline.some(r=>r.year===year)?timeline:series).map(r=>{
    const el=bar(r,maximum,key,r.year)
    el.setAttribute('aria-pressed',r.year===year)
    el.onclick=()=>{$('year').value=r.year;update();$('trend').querySelector('[aria-pressed=true]').focus({preventScroll:true})}
    return el
  }))
  const level=Math.max(1,...group.map(r=>r[key]))
  const filtered=group.filter(r=>(r.site+' zone '+r.zone+' '+r.type).toLowerCase().includes($('search').value.trim().toLowerCase()))
  $('ranking').replaceChildren(...filtered.map(r=>{
    const el=bar(r,level,key,r.site)
    el.setAttribute('aria-pressed',r.site===site)
    el.onclick=()=>{$('site').value=r.site;update();$('ranking').querySelector('[aria-pressed=true]').focus({preventScroll:true})}
    return el
  }))
  if(!filtered.length) $('ranking').append(node('p','No matching facilities. Try a shorter name or a zone number.'))
  $('hoursNote').textContent='Select a row to change the year or facility. Values in hours. '+(point?'Zone '+point.zone+' · '+point.type:'No row for this year.')
  $('readout').replaceChildren(
    stat(labels[key]+' hours · '+year,point?number(point[key]):'—',site),
    stat('Yearly change',diff===null?'—':(diff>0?'+':'')+number(diff),diff===null?'No comparable prior year':'vs '+number(previous[key])+' hours in '+previous.year),
    stat('Temporary',point?number(point.temporary):'—','hours in '+year),
    stat('Scheduled',point?number(point.scheduled):'—','hours in '+year))
}
function drawNotices(){
  const site=$('site').value,month=$('year').value
  const selection=rows.filter(r=>(site==='All facilities'||site===r.site) &&
    (mode==='sk'||month==='All months'||r.issued.startsWith(month)))
  const count=selection.filter(r=>r.windows.length).length
  const {hours,overnight,weekend}=overlaps(selection)
  const show=n=>count?number(n):'—'
  $('readout').replaceChildren(stat('Notices',selection.length,count+' with a fixed window'),
    stat('Announced hours',show(hours),'Local clock time'),stat('Overnight hours',show(overnight),'10 pm to 6 am'),stat('Weekend hours',show(weekend),'Saturday and Sunday'))
  $('meaning').textContent='Announced windows only. Actual closures can differ. '+(mode==='sk'?'Edition dated '+historyBook.sk.find(r=>r.captured===$('edition').value).edition+'.':'Release summaries can omit details. Possible amendments and unclear times are excluded from hours.')
  const size=config.noticesPerPage
  const shown=selection.slice(page*size,(page+1)*size)
  $('ledger').replaceChildren(...shown.map(r=>{
    const item=node('article')
    const name=node('div')
    name.append(node('b',r.site),node('small',r.issued?'Release · '+r.issued:'SHA · Saskatchewan'))
    const link=node('a','Source ↗')
    link.href=r.url
    item.append(name,node('span',r.windows.length?r.windows[0].map(pretty).join(' → '):r.kind),
      node('strong',r.windows.length?number(overlaps([r]).hours)+' h':'—'),link)
    return item
  }))
  if(!shown.length) $('ledger').append(node('p','No notices in this selection. Check a different month or expand the facility list.'))
  $('pager').hidden=selection.length<=size
  $('pages').textContent=(page+1)+' of '+Math.ceil(selection.length/size)
  $('prev').disabled=page===0
  $('next').disabled=selection.length<=(page+1)*size
  exportData=selection.map(r=>({...r,edition:$('edition').value,start:r.windows[0]?.[0]||r.start,end:r.windows[0]?.[1]}))
  fields=['edition','site','issued','kind','start','end','url','captured']
}
function update(reset=true){
  if(reset) page=0
  if(mode==='ns') drawAnnual()
  else drawNotices()
  $('save').disabled=!exportData.length
  const params=new URLSearchParams({view:mode,site:$('site').value,edition:$('edition').value})
  if(mode!=='sk') params.set('year',$('year').value)
  if(mode==='ns') params.set('metric',$('metric').value)
  history.replaceState(null,'','#'+params)
  $('stamp').textContent=groupName[mode]+' · Saved '+pretty($('edition').value)+' UTC · Last checked '+pretty(status[mode])+' UTC'+(status.errors[mode]?' · Refresh failed. Showing previous data.':'')
}
async function read(path){
  const response=await fetch(path)
  if(!response.ok) throw Error('Missing '+path)
  return response.json()
}
try{
  ;[config,historyBook,status]=await Promise.all(['./config.json','./data/archive.json','./data/status.json'].map(read))
  for (const key of Object.keys(groupName)) $(key).onclick=()=>modeChanged(key)
  for (const key of ['year','site','metric']) $(key).onchange=()=>update()
  $('edition').onchange=()=>editionChanged()
  $('search').oninput=drawAnnual
  for(const key of ['next','prev']) $(key).onclick=()=>{page+=key==='next'?1:-1;update(false);$('ledger').scrollIntoView({block:'start'})}
  $('share').onclick=async()=>{
    try{await navigator.clipboard.writeText(location.href);$('share').textContent='Copied'}
    catch{$('share').textContent='Copy address bar'}
    setTimeout(()=>$('share').textContent='Copy link',2500)
  }
  $('save').onclick=()=>{
    const a=node('a')
    a.href=URL.createObjectURL(new Blob([csv(exportData,fields)],{type:'text/csv;charset=utf-8'}))
    a.download='er-hours-'+mode+'-'+$('edition').value.slice(0,10)+'.csv'
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
  }
  modeChanged(Object.hasOwn(groupName,fragment.get('view'))?fragment.get('view'):'ns',true)
  $('loading').hidden=true
  $('app').hidden=false
}catch(error){
  $('loading').textContent='Could not load the archive. Reload the page or use the source links below.'
  console.error(error)
}
