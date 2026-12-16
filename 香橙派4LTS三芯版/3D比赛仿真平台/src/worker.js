import Interpreter from 'js-interpreter'
onmessage=({data:{src,obs}})=>{
 try{
  const vm=new Interpreter(src+'\n;JSON.stringify(decide('+JSON.stringify(obs)+'))')
  let n=0
  while(vm.step())if(++n>50000)throw Error('超出解释器步数')
  postMessage(JSON.parse(vm.value))
 }catch(e){postMessage({error:String(e)})}
}
