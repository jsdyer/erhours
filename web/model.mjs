export const distinct = values => [...new Set(values)].sort()
export const number = n => new Intl.NumberFormat('en-CA',{maximumFractionDigits:1}).format(n)

export function byYear(rows, site, year, key) {
  const series = rows.filter(r=>r.site===site).sort((a,b)=>a.year.localeCompare(b.year))
  const group = rows.filter(r=>r.year===year).sort((a,b)=>b[key]-a[key] || a.site.localeCompare(b.site))
  const point = series.find(r=>r.year===year)
  const previous = series.find(r=>Number(r.year.slice(0,4))===Number(year.slice(0,4))-1)
  const diff = previous && point ? point[key]-previous[key] : null
  return {series,group,point,previous,diff}
}

// Use a fixed UTC axis for local wall-clock labels. This keeps a local Saturday
// on Saturday in every visitor's time zone, including across midnight.
export function overlaps(records) {
  const bins=new Map()
  for (const record of records) {
    if (!bins.has(record.site)) bins.set(record.site,[])
    bins.get(record.site).push(...record.windows)
  }
  let hours=0,overnight=0,weekend=0
  for (const ranges of bins.values()) {
    let prior=0
    for (const [start,end] of ranges.sort((a,b)=>a[0].localeCompare(b[0]))) {
      const finish=Date.parse(end+'Z')
      let t=Math.max(prior,Date.parse(start+'Z'))
      prior=Math.max(prior,finish)
      while(t<finish) {
        const date=new Date(t), next=Math.min(finish,t-t%3600000+3600000)
        const duration=(next-t)/3600000
        hours+=duration
        if (date.getUTCHours()>=22 || date.getUTCHours()<6) overnight+=duration
        if ([0,6].includes(date.getUTCDay())) weekend+=duration
        t=next
      }
    }
  }
  return {hours,overnight,weekend}
}

export function bcEdition(notices, stamp) {
  const latest=new Map()
  for(const row of notices) if(row.captured<=stamp) latest.set(row.url,row)
  // Set aside a potentially superseded interval if an overlapping reopening
  // bulletin cannot be matched precisely. Never infer an actual reopening time.
  const rows=[...latest.values()].sort((a,b)=>b.issued.localeCompare(a.issued))
  const updates=rows.filter(r=>r.kind==='Reopening')
  return rows.map(row=>{
    if(row.windows.some(([start,end])=>updates.some(u=>u.site===row.site && u.issued>=row.issued &&
      u.issued<=end.slice(0,10) && Date.parse(start+'Z')-Date.parse(u.issued)<=2*86400000)))
      return {...row,windows:[],kind:'Possible amendment'}
    return row
  })
}

export function csv(rows, fields) {
  const escape=value=>'"'+String(value??'').replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"'
  return [fields,...rows.map(r=>fields.map(key=>r[key]))].map(row=>row.map(escape).join(',')).join('\r\n')
}
