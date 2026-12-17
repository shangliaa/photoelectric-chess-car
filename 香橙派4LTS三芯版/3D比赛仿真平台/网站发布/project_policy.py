"""Browser only. Interpret an explicit AST subset, never execute imported modules."""
from policy import ast, math, OPS, FUN, Policy as Single

class Policy:
    def __init__(self,src):
        if isinstance(src,str):
            self.single=Single(src)
            return
        self.single=None
        self.functions={}
        self.alias={}
        self.state={}
        if 'main' not in src: raise ValueError('多文件入口需要 main.py')
        for mod,text in src.items():
            tree=ast.parse(text,filename=mod+'.py')
            if sum(1 for _ in ast.walk(tree))>1500: raise ValueError(mod+'.py 过于复杂')
            names=self.alias[mod]={}
            for f in tree.body:
                if isinstance(f,ast.ImportFrom) and not f.level and f.module in (*src,'robot','math'):
                    for a in f.names:
                        if a.name=='*': raise ValueError('请明确导入函数名')
                        names[a.asname or a.name]=(f.module,a.name)
                elif isinstance(f,ast.FunctionDef) and not (f.decorator_list or f.args.defaults or f.args.vararg or f.args.kwarg or f.args.kwonlyargs or f.args.posonlyargs):
                    self.functions[mod,f.name]=f
                elif isinstance(f,ast.Assign) and len(f.targets)==1 and isinstance(f.targets[0],ast.Name):
                    value=ast.literal_eval(f.value)
                    if type(value) not in (int,float): raise ValueError('模块常量仅支持数值')
                    names[f.targets[0].id]=value
                else: raise ValueError(f'{mod}.py:{f.lineno} 仅支持 from 导入、数字常量和函数')
        for names in self.alias.values():
            for ref in names.values():
                if isinstance(ref,tuple) and ref not in self.functions and not (ref[0]=='robot' and ref[1] in 'camera lidar pose goal millis motor read write'.split() or ref[0]=='math' and ref[1] in FUN):
                    raise ValueError('未知接口 '+'.'.join(ref))
        if ('main','decide') not in self.functions: raise ValueError('main.py 缺少 decide(obs)')

    def __call__(self,obs):
        if self.single: return self.single(obs)
        self.left=5000
        self.obs=obs
        result=self.invoke('main','decide',[obs],0)
        if not isinstance(result,list) or len(result)!=2: raise ValueError('需要返回两个轮速')
        return result

    def invoke(self,mod,name,args,depth):
        if depth>12: raise ValueError('函数嵌套超过 12 层')
        f=self.functions[mod,name]
        if len(args)!=len(f.args.args): raise ValueError(name+' 参数数量错误')
        env={a.arg:v for a,v in zip(f.args.args,args)}
        names=self.alias[mod]
        def call(key,values):
            target,fn=names.get(key,(mod,key))
            if target=='robot':
                def write(k,v):
                    if not isinstance(k,str) or len(k)>40 or (k not in self.state and len(self.state)>=64): raise ValueError('状态键超限')
                    self.state[k]=number(v)
                    return v
                return dict(camera=lambda:self.obs['pieces'],lidar=lambda:self.obs['scan'],
                    pose=lambda:self.obs['pose'],goal=lambda:self.obs['goal'],
                    millis=lambda:round(self.obs['time']*1000),motor=lambda l,r:[number(l),number(r)],
                    read=lambda k:self.state.get(k,0),write=write)[fn](*values)
            if (target,fn) in self.functions: return self.invoke(target,fn,values,depth+1)
            if fn=='len': return len(values[0])
            return number(FUN[fn](*(number(x) for x in values)))
        def val(n):
            self.left-=1
            if self.left<0: raise ValueError("超出每帧计算预算")
            if isinstance(n,ast.Constant): return n.value
            if isinstance(n,ast.Name): return env[n.id] if n.id in env else names[n.id]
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
                if n.keywords: raise ValueError("仅支持位置参数")
                return call(n.func.id,[val(x) for x in n.args])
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
                elif isinstance(n,ast.Expr) and isinstance(n.value,ast.Call): val(n.value)
                elif isinstance(n,ast.Return):
                    return val(n.value)
                else: raise ValueError('只支持赋值、条件和返回左右轮百分比')
        return run(f.body)
