// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.30;

import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract Auction is ReentrancyGuard {
    error InvalidTerms();
    error WrongPhase();
    error SellerBid();
    error LowBid();
    error InvalidCommit();
    error InvalidReveal();
    error InvalidClaim();
    error NoCredit();
    error TransferFailed();

    struct Lot {
        address seller;
        uint8 mode;
        uint256 reserve;
        uint256 increment;
        uint256 deposit;
        uint256 end;
        uint256 close;
        uint256 cap;
        address leader;
        uint256 price;
        uint256 count;
        bool settled;
    }
    struct Entry { bytes32 digest; uint256 order; bool consumed; }

    uint256 public total;
    uint256 public escrow;
    uint256 public payableTotal;
    mapping(uint256 => Lot) public lots;
    mapping(uint256 => mapping(address => Entry)) public entries;
    mapping(address => uint256) public credit;

    event Opened(uint256 indexed lot, address indexed seller, uint8 mode);
    event Leading(uint256 indexed lot, address indexed bidder, uint256 price);
    event Committed(uint256 indexed lot, address indexed bidder, bytes32 digest);
    event Revealed(uint256 indexed lot, address indexed bidder, uint256 price);
    event Settled(uint256 indexed lot, address indexed winner, uint256 price);
    event Credited(address indexed recipient, uint256 amount);
    event Withdrawn(address indexed recipient, uint256 amount);

    function open(uint8 mode, uint256 reserve, uint256 increment, uint256 duration,
                  uint256 revealPeriod, uint256 deposit) external returns (uint256 lot) {
        if (mode>1 || reserve==0 || duration<30 || duration>30 days ||
            (mode==0 && (increment==0 || deposit!=0 || revealPeriod!=0)) ||
            (mode==1 && (increment!=0 || deposit<reserve || revealPeriod<30 || revealPeriod>30 days)))
            revert InvalidTerms();
        lot=++total;
        Lot storage a=lots[lot];
        a.seller=msg.sender;
        a.mode=mode;
        a.reserve=reserve;
        a.increment=increment;
        a.deposit=deposit;
        a.end=block.timestamp+duration;
        a.close=a.end+revealPeriod;
        a.cap=a.end+(mode==0 ? 120 : 0);
        emit Opened(lot,msg.sender,mode);
    }

    function bidding(Lot storage a,uint8 mode) private view {
        if (a.mode!=mode || block.timestamp>=a.end) revert WrongPhase();
        if (a.seller==msg.sender) revert SellerBid();
    }

    function release(address recipient,uint256 amount) private {
        if (amount==0) return;
        escrow-=amount;
        credit[recipient]+=amount;
        payableTotal+=amount;
        emit Credited(recipient,amount);
    }

    function bid(uint256 lot) external payable {
        Lot storage a=lots[lot];
        bidding(a,0);
        if (msg.value<a.reserve || (a.leader!=address(0) &&
            (msg.value<=a.price || msg.value-a.price<a.increment))) revert LowBid();
        escrow+=msg.value;
        release(a.leader,a.price);
        a.leader=msg.sender;
        a.price=msg.value;
        uint256 extended=block.timestamp+30;
        if (extended>a.end) {
            a.end=extended>a.cap ? a.cap : extended;
            a.close=a.end;
        }
        emit Leading(lot,msg.sender,msg.value);
    }

    function commitment(uint256 lot,address bidder,uint256 amount,bytes32 salt) public view returns(bytes32){
        return keccak256(abi.encode(block.chainid,address(this),lot,bidder,amount,salt));
    }

    function commit(uint256 lot,bytes32 digest) external payable {
        Lot storage a=lots[lot];
        bidding(a,1);
        Entry storage e=entries[lot][msg.sender];
        if (digest==bytes32(0) || msg.value!=a.deposit || e.order!=0) revert InvalidCommit();
        e.order=++a.count;
        e.digest=digest;
        escrow+=msg.value;
        emit Committed(lot,msg.sender,digest);
    }

    function reveal(uint256 lot,uint256 amount,bytes32 salt) external {
        Lot storage a=lots[lot];
        if (a.mode!=1 || block.timestamp<a.end || block.timestamp>=a.close) revert WrongPhase();
        Entry storage e=entries[lot][msg.sender];
        if (e.consumed || e.order==0 || amount>a.deposit ||
            e.digest!=commitment(lot,msg.sender,amount,salt)) revert InvalidReveal();
        e.consumed=true;
        if (amount>=a.reserve && (amount>a.price ||
            (amount==a.price && e.order<entries[lot][a.leader].order))) {
            release(a.leader,a.price);
            a.leader=msg.sender;
            a.price=amount;
            release(msg.sender,a.deposit-amount);
            emit Leading(lot,msg.sender,amount);
        } else {
            release(msg.sender,a.deposit);
        }
        emit Revealed(lot,msg.sender,amount);
    }

    function finish(uint256 lot) external {
        Lot storage a=lots[lot];
        if (a.seller==address(0) || a.settled || block.timestamp<a.close) revert WrongPhase();
        a.settled=true;
        release(a.seller,a.price);
        emit Settled(lot,a.leader,a.price);
    }

    function reclaim(uint256 lot) external {
        Lot storage a=lots[lot];
        if (!a.settled || a.mode!=1) revert WrongPhase();
        Entry storage e=entries[lot][msg.sender];
        if (e.consumed || e.order==0) revert InvalidClaim();
        e.consumed=true;
        release(msg.sender,a.deposit);
    }

    function withdraw() external nonReentrant {
        uint256 amount=credit[msg.sender];
        if (amount==0) revert NoCredit();
        credit[msg.sender]=0;
        payableTotal-=amount;
        (bool success,)=payable(msg.sender).call{value:amount}("");
        if (!success) revert TransferFailed();
        emit Withdrawn(msg.sender,amount);
    }
}
