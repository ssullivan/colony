// Same ATen operators and float32 operation order as drive_response.predict.
// ctypes releases the GIL throughout the recurrence.
#include <ATen/ATen.h>
#include <c10/core/InferenceMode.h>
#include <cstring>

extern "C" __declspec(dllexport) int predict_drive(
    int n, float speed, float thrust, float* commands,
    float* w1, float* b1, float* w2, float* b2, float* out) noexcept {
    try {
        c10::InferenceMode guard;
        auto opts = at::TensorOptions().dtype(at::kFloat).device(at::kCPU);
        auto u = at::from_blob(commands,{4,n},opts);
        auto a = at::from_blob(w1,{24,3},opts);
        auto b = at::from_blob(b1,{24},opts);
        auto c = at::from_blob(w2,{1,24},opts);
        auto d = at::from_blob(b2,{1},opts);
        auto v = at::full({4},speed,opts);
        auto m = at::full({4},thrust,opts);
        std::vector<at::Tensor> steps;
        steps.reserve(n);
        for (const auto& cmd : u.unbind(1)) {
            auto h = at::tanh(at::linear(at::stack({v,cmd,m},1),a,b));
            auto t = at::linear(h,c,d).flatten().clamp(-1.,1.);
            m = .57375*m+.42625*t;
            v = v+.05*(2.1*m-v*(.55+.7*v.abs()))/.9;
            steps.push_back(v);
        }
        auto values = at::stack(steps,1).contiguous();
        std::memcpy(out,values.data_ptr<float>(),4*n*sizeof(float));
        return 1;
    } catch (...) {
        return 0;
    }
}
