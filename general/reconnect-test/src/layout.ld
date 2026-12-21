ENTRY(entry)
SECTIONS {
 . = 0x140001000;
 .text : { *(.text .text.*) }
 . = ALIGN(0x1000);
 .rdata : { *(.rodata .rodata.*) }
 . = ALIGN(0x1000);
 .data : { *(.data .data.*) }
 . = ALIGN(0x1000);
 .idata : { *(.idata) }
 . = ALIGN(0x1000);
 .bss : { *(.bss .bss.* COMMON) }
 /DISCARD/ : { *(.comment .note.* .eh_frame .eh_frame_hdr .got .got.*) }
}
