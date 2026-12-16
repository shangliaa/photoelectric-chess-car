const fs=require('fs')
const read=f=>fs.readFileSync('../示例队伍/'+f,'utf8')
module.exports={
 'drive.js':read('drive.js'),'drive.py':read('drive.py'),'team.json':read('team.json'),
 'car.obj':`# +X forward, Y up
v -135 0 -76
v -135 0 76
v 135 0 76
v 135 0 -76
v -135 90 -76
v -135 90 76
v 135 35 76
v 135 35 -76
f 4 3 2 1
f 5 6 7 8
f 1 2 6 5
f 2 3 7 6
f 3 4 8 7
f 4 1 5 8
`
}