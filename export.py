"""Export inference only from the desktop school and the body it was trained with."""
import hashlib
import json
from pathlib import Path
import sys
import torch
from torch import nn
sys.path.insert(0, str(Path(__file__).resolve().parent / 'unreal/python'))
from world import World
from retina import pack
from body import Body
from descriptor import Descriptor

torch.set_num_threads(1)
torch.manual_seed(42)
torch.backends.mha.set_fastpath_enabled(False)
ck = torch.load('Local/school.pt', map_location='cpu', weights_only=True)
assert '1798342014917905100' in ck['body'] and ck['passes']==2 and ck['horizon']==24
body = Body()
body.load_state_dict(torch.load('Local/body.pt', map_location='cpu', weights_only=True)['model'])

class Forecast(nn.Module):
    def __init__(self):
        super().__init__()
        self.world = World()
        self.world.restore(ck['world'])
        self.world.passes = ck['passes']

    def forward(self, frames, sensors, routes):
        # No target or gaze in free swimming. Preserve foveated temporal inputs.
        h = self.world.encode(pack(frames), sensors)
        return self.world.imagine(h.expand(9,-1),routes)[:,:,35:38]

def export(name, model, inputs):
    model.eval()
    tensors = tuple(inputs.values())
    with torch.no_grad():
        expected = model(*tensors)
        torch.onnx.export(model, tensors, 'assets/'+name+'.onnx', input_names=list(inputs),
                          output_names=['out'], opset_version=17, dynamo=False)
    # Test data can be reconstructed without the full training set.
    return dict(shape=list(expected.shape), y=expected.flatten().tolist())

def sample(shape):
    n = 1
    for k in shape: n *= k
    return ((torch.arange(n)*37+torch.arange(n)//183*73)%251).reshape(shape).float()

refs = {}
refs['forecast'] = export('forecast', Forecast(), dict(frames=sample((1,4,256,256)).byte(),
      sensors=sample((1,15))*.0001,routes=sample((9,24,3))*.005))
refs['motor'] = export('motor', body, {k:sample((1,n))*.002 for k,n in
    zip(['speed','rates','motor','request','angle_error','ref_rate','ref_motor'],[1,3,4,4,3,3,3])})
refs['patch'] = export('patch',Descriptor(ck['descriptor']), dict(patches=sample((48,121))))
Path('tests/reference.json').write_text(json.dumps(refs,separators=(',',':')))
print(ck['counters'],ck['body'])
for f in Path('Local').glob('*.pt'):
    print(f,hashlib.sha256(f.read_bytes()).hexdigest())
