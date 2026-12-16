"""Small expression language using Python syntax. No eval, imports, attributes or loops."""
import ast
import math
import operator as op

OPS = {ast.Add:op.add,ast.Sub:op.sub,ast.Mult:op.mul,ast.Div:op.truediv,
       ast.Mod:op.mod,ast.Lt:op.lt,ast.LtE:op.le,ast.Gt:op.gt,ast.GtE:op.ge,
       ast.Eq:op.eq,ast.NotEq:op.ne}
FUN = dict(abs=abs,min=min,max=max,round=round,len=len,atan2=math.atan2,
           hypot=math.hypot,degrees=math.degrees)

class Policy:
    def __init__(self,src):
        tree = ast.parse(src)
        if len(list(ast.walk(tree)))>600 or len(tree.body)!=1 or not isinstance(tree.body[0],ast.FunctionDef):
            raise ValueError('只支持单个 decide(obs) 函数，最多 600 个语法节点')
        f = tree.body[0]
        if f.name!='decide' or len(f.args.args)!=1:
            raise ValueError('请定义 decide(obs)')
        self.arg,self.body = f.args.args[0].arg,f.body

    def __call__(self,obs):
        env = {self.arg:obs}
        def val(n):
            if isinstance(n,ast.Constant): return n.value
            if isinstance(n,ast.Name): return env[n.id]
            if isinstance(n,ast.Subscript): return val(n.value)[val(n.slice)]
            if isinstance(n,ast.UnaryOp) and isinstance(n.op,ast.Not): return not val(n.operand)
            if isinstance(n,ast.IfExp): return val(n.body if val(n.test) else n.orelse)
            if isinstance(n,ast.BoolOp):
                for node in n.values:
                    r = val(node)
                    if bool(r)==isinstance(n.op,ast.Or): break
                return r
            if isinstance(n,ast.Compare) and len(n.ops)==1:
                a,b = val(n.left),val(n.comparators[0])
                if type(a) in (int,float,str,bool,type(None)) and type(b) in (int,float,str,bool,type(None)):
                    return OPS[type(n.ops[0])](a,b)
            if isinstance(n,(ast.List,ast.Tuple)): return [number(val(x)) for x in n.elts]
            if isinstance(n,ast.BinOp):
                return number(OPS[type(n.op)](number(val(n.left)),number(val(n.right))))
            if isinstance(n,ast.UnaryOp) and isinstance(n.op,ast.USub): return -number(val(n.operand))
            if isinstance(n,ast.Call) and isinstance(n.func,ast.Name):
                if n.func.id=='len': return len(val(n.args[0]))
                return number(FUN[n.func.id](*(number(val(a)) for a in n.args)))
            raise ValueError('不支持的策略表达式 '+type(n).__name__)
        def number(v):
            if type(v) in (float,int) and abs(v)<=1e10: return v
            raise ValueError('需要有限数值')
        def run(body):
            for n in body:
                if isinstance(n,ast.If):
                    r = run(n.body if val(n.test) else n.orelse)
                    if r is not None: return r
                elif isinstance(n,ast.Assign) and isinstance(n.targets[0],ast.Name):
                    env[n.targets[0].id] = val(n.value)
                elif isinstance(n,ast.Return):
                    return val(n.value)
                else: raise ValueError('只支持赋值、条件和返回左右轮百分比')
        result = run(self.body)
        if not isinstance(result,list) or len(result)!=2: raise ValueError('需要返回两个轮速')
        return list(map(number,result))
