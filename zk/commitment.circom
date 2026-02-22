pragma circom 2.0.0;

include "circomlib/circuits/sha256/sha256.circom";
include "circomlib/circuits/bitify.circom";

template Commitment() {
    signal input name[32];    // 32 bytes
    signal input secret[32];  // 32 bytes

    signal bits[64*8];        // 64 bytes * 8 bits

    component b2b_name[32];
    component b2b_secret[32];

    for (var i = 0; i < 32; i++) {
        b2b_name[i] = Num2Bits(8);
        b2b_name[i].in <== name[i];
        for (var j = 0; j < 8; j++) {
            bits[i*8 + j] <== b2b_name[i].out[j];
        }

        b2b_secret[i] = Num2Bits(8);
        b2b_secret[i].in <== secret[i];
        for (var j = 0; j < 8; j++) {
            bits[32*8 + i*8 + j] <== b2b_secret[i].out[j];
        }
    }

    component hash = Sha256(64*8);
    for (var i = 0; i < 64*8; i++) {
        hash.in[i] <== bits[i];
    }

    signal output out[256];    // hash de 256 bytes
    for (var i = 0; i < 256; i++) {
        out[i] <== hash.out[i];
    }
}

component main = Commitment();
